const SERVICE_NAME: &str = "com.haven.app.ai";

/// Whitelist provider AI yang didukung. Mengembalikan provider apa adanya
/// bila valid, agar aman dipakai sebagai account key credential store.
pub fn validate_provider(provider: &str) -> Result<&str, String> {
    match provider {
        "gemini" | "openai" => Ok(provider),
        _ => Err("INVALID_PROVIDER".to_string()),
    }
}

#[cfg(windows)]
fn entry_for(provider: &str) -> Result<keyring::Entry, String> {
    let provider = validate_provider(provider)?;
    keyring::Entry::new(SERVICE_NAME, provider)
        .map_err(|e| format!("failed to access credential store: {e}"))
}

/// Ambil API key provider dari Windows Credential Manager.
/// Hanya dipakai internal Rust; tidak pernah diekspos ke WebView.
pub fn get_provider_key(provider: &str) -> Result<Option<String>, String> {
    let provider = validate_provider(provider)?;

    #[cfg(windows)]
    {
        let entry = entry_for(provider)?;
        match entry.get_password() {
            Ok(key) => Ok(Some(key)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(e) => Err(format!("failed to read credential: {e}")),
        }
    }

    #[cfg(not(windows))]
    {
        let _ = provider;
        Err("credential store is only supported on Windows".to_string())
    }
}

#[tauri::command]
pub fn set_ai_api_key(provider: String, api_key: String) -> Result<(), String> {
    let provider = validate_provider(&provider)?;
    let api_key = api_key.trim();
    if api_key.is_empty() {
        return Err("API_KEY_EMPTY".to_string());
    }

    #[cfg(windows)]
    {
        let entry = entry_for(provider)?;
        entry
            .set_password(api_key)
            .map_err(|e| format!("failed to store credential: {e}"))
    }

    #[cfg(not(windows))]
    {
        let _ = (provider, api_key);
        Err("credential store is only supported on Windows".to_string())
    }
}

#[tauri::command]
pub fn has_ai_api_key(provider: String) -> Result<bool, String> {
    Ok(get_provider_key(&provider)?.is_some())
}

#[tauri::command]
pub fn delete_ai_api_key(provider: String) -> Result<(), String> {
    let provider = validate_provider(&provider)?;

    #[cfg(windows)]
    {
        let entry = entry_for(provider)?;
        match entry.delete_credential() {
            Ok(()) => Ok(()),
            Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(format!("failed to delete credential: {e}")),
        }
    }

    #[cfg(not(windows))]
    {
        let _ = provider;
        Err("credential store is only supported on Windows".to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validate_provider_accepts_whitelist() {
        assert_eq!(validate_provider("gemini"), Ok("gemini"));
        assert_eq!(validate_provider("openai"), Ok("openai"));
    }

    #[test]
    fn validate_provider_rejects_unknown() {
        assert!(validate_provider("").is_err());
        assert!(validate_provider("grok").is_err());
        assert!(validate_provider("GEMINI").is_err());
        assert!(validate_provider(" gemini").is_err());
    }
}
