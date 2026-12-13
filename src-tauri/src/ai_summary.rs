use std::sync::OnceLock;
use std::time::Duration;

use tauri_plugin_http::reqwest;

use crate::secrets;

static HTTP_CLIENT: OnceLock<Result<reqwest::Client, String>> = OnceLock::new();

fn http_client() -> Result<&'static reqwest::Client, String> {
    HTTP_CLIENT
        .get_or_init(|| {
            reqwest::Client::builder()
                .timeout(Duration::from_secs(REQUEST_TIMEOUT_SECS))
                .build()
                .map_err(|_| "HTTP_CLIENT_ERROR".to_string())
        })
        .as_ref()
        .map_err(|e| e.clone())
}

const MAX_MASKED_PROMPT_CHARS: usize = 12000;
const REQUEST_TIMEOUT_SECS: u64 = 25;
const GEMINI_ENDPOINT: &str =
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent";
const OPENAI_ENDPOINT: &str = "https://api.openai.com/v1/chat/completions";
const OPENAI_MODEL: &str = "gpt-4o-mini";

fn validate_masked_prompt(masked_prompt: &str) -> Result<(), String> {
    if masked_prompt.chars().count() > MAX_MASKED_PROMPT_CHARS {
        return Err("PROMPT_TOO_LONG".to_string());
    }
    if masked_prompt.trim().is_empty() {
        return Err("PROMPT_EMPTY".to_string());
    }
    Ok(())
}

fn contains_mask_token(text: &str) -> bool {
    text.split('[').skip(1).any(|rest| {
        let Some(end) = rest.find(']') else {
            return false;
        };
        let token = &rest[..end];
        ["EMAIL_", "TELP_", "NOMINAL_", "ENTITAS_"].iter().any(|prefix| {
            token
                .strip_prefix(prefix)
                .is_some_and(|suffix| !suffix.is_empty() && suffix.bytes().all(|b| b.is_ascii_digit()))
        })
    })
}

fn gemini_system_instruction(masked_text: &str) -> String {
    let token_rule = if contains_mask_token(masked_text) {
        "Pertahankan persis token samaran yang sudah ada di teks, dan jangan pernah membuat placeholder baru sendiri."
    } else {
        "Tulis semua nama orang, perusahaan, dan lokasi apa adanya tanpa menyamarkan."
    };
    format!(
        "Ringkas email berikut dalam Bahasa Indonesia secara langsung. Baca seluruh riwayat thread untuk memahami konteks, lalu fokus mereview inti, maksud, dan aksi/keputusan dari email terakhir (bagian [Email Terakhir] bila ada). Hanya gunakan fakta eksplisit dari thread; jangan mengarang tenggat, PIC, atau keputusan. {token_rule} Isi JSON: inti = 1 paragraf singkat berisi inti dan maksud utama email terakhir sesuai konteks thread, nyatakan jelas jika hanya update/FYI, tanpa markdown/bullet; aksi = tindakan konkret dan PIC yang harus bertindak atau null jika tidak ada; tenggat = jadwal/batas waktu eksplisit atau null jika tidak ada."
    )
}

fn build_gemini_payload(masked_text: &str) -> serde_json::Value {
    serde_json::json!({
        "systemInstruction": { "parts": [{ "text": gemini_system_instruction(masked_text) }] },
        "contents": [{ "parts": [{ "text": masked_text }] }],
        "generationConfig": {
            "temperature": 0.0,
            "responseMimeType": "application/json",
            "responseSchema": {
                "type": "OBJECT",
                "properties": {
                    "inti": { "type": "STRING" },
                    "aksi": { "type": "STRING", "nullable": true },
                    "tenggat": { "type": "STRING", "nullable": true }
                },
                "required": ["inti"]
            }
        }
    })
}

fn assemble_summary_text(text: &str) -> String {
    let Ok(value) = serde_json::from_str::<serde_json::Value>(text) else {
        return text.to_string();
    };
    let Some(inti) = value
        .get("inti")
        .and_then(|v| v.as_str())
        .map(str::trim)
        .filter(|s| !s.is_empty())
    else {
        return text.to_string();
    };
    let mut lines = vec![inti.to_string()];
    for (key, label) in [("aksi", "Aksi"), ("tenggat", "Tenggat")] {
        if let Some(field) = value
            .get(key)
            .and_then(|v| v.as_str())
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            lines.push(format!("{label}: {field}"));
        }
    }
    lines.join("\n")
}

fn parse_gemini_response(body: &str) -> Result<String, String> {
    let invalid = || "INVALID_GEMINI_RESPONSE".to_string();
    let value: serde_json::Value = serde_json::from_str(body).map_err(|_| invalid())?;
    let parts = value
        .get("candidates")
        .and_then(|c| c.as_array())
        .and_then(|c| c.first())
        .and_then(|c| c.get("content"))
        .and_then(|c| c.get("parts"))
        .and_then(|p| p.as_array())
        .ok_or_else(invalid)?;
    let text: String = parts
        .iter()
        .filter_map(|p| p.get("text").and_then(|t| t.as_str()))
        .collect();
    if text.trim().is_empty() {
        return Err(invalid());
    }
    Ok(assemble_summary_text(&text))
}

fn parse_openai_response(body: &str) -> Result<String, String> {
    let invalid = || "INVALID_OPENAI_RESPONSE".to_string();
    let value: serde_json::Value = serde_json::from_str(body).map_err(|_| invalid())?;
    let content = value
        .get("choices")
        .and_then(|c| c.as_array())
        .and_then(|c| c.first())
        .and_then(|c| c.get("message"))
        .and_then(|c| c.get("content"))
        .and_then(|c| c.as_str())
        .ok_or_else(invalid)?;
    if content.trim().is_empty() {
        return Err(invalid());
    }
    Ok(content.to_string())
}

async fn send_and_extract<F>(
    client: &reqwest::Client,
    url: &str,
    api_key: &str,
    payload: serde_json::Value,
    parse: F,
) -> Result<String, String>
where
    F: FnOnce(&str) -> Result<String, String>,
{
    // Error mapping sengaja generik: api_key & masked_prompt tidak boleh bocor ke log/pesan error.
    let body = serde_json::to_string(&payload).map_err(|_| "REQUEST_SERIALIZATION_FAILED".to_string())?;
    let request = client
        .post(url)
        .header(reqwest::header::CONTENT_TYPE, "application/json")
        .body(body);
    let request = if url == GEMINI_ENDPOINT {
        request.header("x-goog-api-key", api_key)
    } else {
        request.header(
            reqwest::header::AUTHORIZATION,
            format!("Bearer {api_key}"),
        )
    };
    let response = request
        .send()
        .await
        .map_err(|_| "HTTP_REQUEST_FAILED".to_string())?;
    let status = response.status();
    let text = response
        .text()
        .await
        .map_err(|_| "HTTP_RESPONSE_FAILED".to_string())?;
    if !status.is_success() {
        return Err(format!("AI_PROVIDER_HTTP_{}", status.as_u16()));
    }
    parse(&text)
}

#[tauri::command]
pub async fn summarize_masked_email(
    provider: String,
    masked_prompt: String,
) -> Result<String, String> {
    let provider = secrets::validate_provider(&provider)?;
    validate_masked_prompt(&masked_prompt)?;
    let api_key = secrets::get_provider_key(provider)?
        .ok_or_else(|| "API_KEY_MISSING".to_string())?;

    let client = http_client()?;

    match provider {
        "gemini" => {
            let payload = build_gemini_payload(&masked_prompt);
            send_and_extract(
                client,
                GEMINI_ENDPOINT,
                &api_key,
                payload,
                parse_gemini_response,
            )
            .await
        }
        "openai" => {
            let payload = serde_json::json!({
                "model": OPENAI_MODEL,
                "messages": [{ "role": "user", "content": masked_prompt }]
            });
            send_and_extract(
                client,
                OPENAI_ENDPOINT,
                &api_key,
                payload,
                parse_openai_response,
            )
            .await
        }
        _ => Err("INVALID_PROVIDER".to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validate_provider_whitelist() {
        assert_eq!(secrets::validate_provider("gemini"), Ok("gemini"));
        assert_eq!(secrets::validate_provider("openai"), Ok("openai"));
        assert!(secrets::validate_provider("anthropic").is_err());
        assert!(secrets::validate_provider("").is_err());
    }

    #[test]
    fn validate_masked_prompt_length_and_empty() {
        assert!(validate_masked_prompt("halo").is_ok());
        assert!(validate_masked_prompt(&"a".repeat(MAX_MASKED_PROMPT_CHARS)).is_ok());
        assert_eq!(
            validate_masked_prompt(&"a".repeat(MAX_MASKED_PROMPT_CHARS + 1)),
            Err("PROMPT_TOO_LONG".to_string())
        );
        assert!(validate_masked_prompt("").is_err());
        assert!(validate_masked_prompt("   \n").is_err());
    }

    #[test]
    fn parse_gemini_first_candidate_text() {
        let body = r#"{"candidates":[{"content":{"parts":[{"text":"Ringkasan "},{"text":"email"}]}}]}"#;
        assert_eq!(parse_gemini_response(body), Ok("Ringkasan email".to_string()));
    }

    fn gemini_body_with_text(text: &str) -> String {
        serde_json::json!({
            "candidates": [{ "content": { "parts": [{ "text": text }] } }]
        })
        .to_string()
    }

    #[test]
    fn parse_gemini_assembles_json_summary_into_lines() {
        let inner = serde_json::json!({
            "inti": "Rapat dijadwalkan ulang ke Kamis.",
            "aksi": "Budi mengonfirmasi kehadiran peserta.",
            "tenggat": "Kamis pukul 10.00."
        })
        .to_string();
        assert_eq!(
            parse_gemini_response(&gemini_body_with_text(&inner)),
            Ok("Rapat dijadwalkan ulang ke Kamis.\nAksi: Budi mengonfirmasi kehadiran peserta.\nTenggat: Kamis pukul 10.00.".to_string())
        );
    }

    #[test]
    fn parse_gemini_omits_null_aksi_dan_tenggat() {
        let inner = serde_json::json!({
            "inti": "Hanya update progres mingguan.",
            "aksi": null,
            "tenggat": "Jumat pukul 15.00."
        })
        .to_string();
        assert_eq!(
            parse_gemini_response(&gemini_body_with_text(&inner)),
            Ok("Hanya update progres mingguan.\nTenggat: Jumat pukul 15.00.".to_string())
        );

        let inner = serde_json::json!({
            "inti": "Hanya update progres mingguan.",
            "aksi": null,
            "tenggat": null
        })
        .to_string();
        assert_eq!(
            parse_gemini_response(&gemini_body_with_text(&inner)),
            Ok("Hanya update progres mingguan.".to_string())
        );
    }

    #[test]
    fn parse_gemini_falls_back_to_raw_text_when_json_summary_invalid() {
        assert_eq!(
            parse_gemini_response(&gemini_body_with_text("bukan json")),
            Ok("bukan json".to_string())
        );
        let missing_inti = serde_json::json!({ "aksi": "Budi bertindak." }).to_string();
        assert_eq!(
            parse_gemini_response(&gemini_body_with_text(&missing_inti)),
            Ok(missing_inti.clone())
        );
        let blank_inti =
            serde_json::json!({ "inti": "  ", "aksi": "Budi bertindak.", "tenggat": null })
                .to_string();
        assert_eq!(
            parse_gemini_response(&gemini_body_with_text(&blank_inti)),
            Ok(blank_inti.clone())
        );
    }

    #[test]
    fn parse_gemini_rejects_invalid_and_empty() {
        assert!(parse_gemini_response("not json").is_err());
        assert!(parse_gemini_response("{}").is_err());
        assert!(parse_gemini_response(r#"{"candidates":[]}"#).is_err());
        assert!(parse_gemini_response(
            r#"{"candidates":[{"content":{"parts":[{"text":"  "}]}}]}"#
        )
        .is_err());
    }

    #[test]
    fn gemini_payload_separates_system_instruction_and_generation_config() {
        let masked = "[ENTITAS_1] mengirim laporan.";
        let payload = build_gemini_payload(masked);
        assert_eq!(payload["contents"][0]["parts"][0]["text"], masked);
        let system = payload["systemInstruction"]["parts"][0]["text"]
            .as_str()
            .expect("systemInstruction text");
        assert!(system.contains("seluruh riwayat thread"));
        assert!(system.contains("jangan pernah membuat placeholder baru sendiri"));
        assert!(!system.contains("[ENTITAS_1]"));
        let config = &payload["generationConfig"];
        assert_eq!(config["temperature"].as_f64(), Some(0.0));
        assert_eq!(config["responseMimeType"], "application/json");
        let schema = &config["responseSchema"];
        assert_eq!(schema["type"], "OBJECT");
        assert_eq!(schema["properties"]["inti"]["type"], "STRING");
        assert_eq!(schema["properties"]["aksi"]["type"], "STRING");
        assert_eq!(schema["properties"]["aksi"]["nullable"], true);
        assert_eq!(schema["properties"]["tenggat"]["nullable"], true);
        assert_eq!(schema["required"][0], "inti");
    }

    #[test]
    fn gemini_system_instruction_without_tokens_writes_names_as_is() {
        let system = gemini_system_instruction("Pengirim: Sari\nRapat di Semarang.");
        assert!(system.contains("apa adanya tanpa menyamarkan"));
        assert!(!system.contains("placeholder baru sendiri"));
    }

    #[test]
    fn parse_openai_first_choice_content() {
        let body = r#"{"choices":[{"message":{"content":"Ringkasan email"}}]}"#;
        assert_eq!(parse_openai_response(body), Ok("Ringkasan email".to_string()));
    }

    #[test]
    fn parse_openai_rejects_invalid_and_empty() {
        assert!(parse_openai_response("not json").is_err());
        assert!(parse_openai_response("{}").is_err());
        assert!(parse_openai_response(r#"{"choices":[]}"#).is_err());
        assert!(parse_openai_response(
            r#"{"choices":[{"message":{"content":""}}]}"#
        )
        .is_err());
    }
}
