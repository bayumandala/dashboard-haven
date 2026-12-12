use std::time::Duration;

use tauri_plugin_http::reqwest;

use crate::secrets;

const MAX_MASKED_PROMPT_CHARS: usize = 8000;
const REQUEST_TIMEOUT_SECS: u64 = 25;
const GEMINI_ENDPOINT: &str =
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent";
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
    Ok(text)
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
    let api_key = secrets::get_provider_key(&provider)?
        .ok_or_else(|| "API_KEY_MISSING".to_string())?;
    validate_masked_prompt(&masked_prompt)?;
    let provider = secrets::validate_provider(&provider)?;

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(REQUEST_TIMEOUT_SECS))
        .build()
        .map_err(|_| "HTTP_CLIENT_ERROR".to_string())?;

    match provider {
        "gemini" => {
            let payload = serde_json::json!({
                "contents": [{ "parts": [{ "text": masked_prompt }] }]
            });
            send_and_extract(
                &client,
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
                &client,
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
