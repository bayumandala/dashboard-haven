use serde::{Deserialize, Serialize};

#[cfg(windows)]
use std::io::Read;
#[cfg(windows)]
use std::process::{Command, Output, Stdio};
#[cfg(windows)]
use std::time::{Duration, Instant};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;
#[cfg(windows)]
const SUBPROCESS_TIMEOUT: Duration = Duration::from_secs(25);

const MAX_BODY_CHARS: usize = 8000;
const MAX_ENTRY_ID_LEN: usize = 512;
const DEFAULT_HOURS: u32 = 48;

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct RawOutlookEmail {
    pub entry_id: String,
    pub conversation_id: Option<String>,
    pub unread: Option<bool>,
    pub message_class: String,
    pub sender_name: String,
    pub sender_email: Option<String>,
    pub subject: String,
    pub received_at: String,
    pub to: String,
    pub cc: String,
    pub importance: i32,
    pub flag_status: i32,
    pub has_calendar_attachment: bool,
    pub body_text: String,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct OutlookFetchResponse {
    pub status: String,
    pub emails: Vec<RawOutlookEmail>,
    pub message: Option<String>,
}

fn clamp_hours(hours: u32) -> u32 {
    if hours == 0 {
        DEFAULT_HOURS
    } else {
        hours.clamp(1, 168)
    }
}

fn validate_entry_id(entry_id: &str) -> Result<(), String> {
    if entry_id.is_empty() {
        return Err("entry_id must not be empty".to_string());
    }
    if entry_id.len() > MAX_ENTRY_ID_LEN {
        return Err("entry_id is too long".to_string());
    }
    if !entry_id.chars().all(|c| c.is_ascii_alphanumeric()) {
        return Err("entry_id contains invalid characters".to_string());
    }
    Ok(())
}

#[cfg(any(windows, test))]
fn truncate_body(body: &str) -> String {
    if body.chars().count() <= MAX_BODY_CHARS {
        return body.to_string();
    }
    body.chars().take(MAX_BODY_CHARS).collect()
}

#[cfg(any(windows, test))]
fn normalize_response(mut response: OutlookFetchResponse) -> OutlookFetchResponse {
    for email in &mut response.emails {
        email.body_text = truncate_body(&email.body_text);
    }
    response
}

#[cfg(any(windows, test))]
fn parse_fetch_response(stdout: &str) -> Result<OutlookFetchResponse, String> {
    let trimmed = stdout.trim().trim_start_matches('\u{feff}');
    if trimmed.is_empty() {
        return Err("empty Outlook response".to_string());
    }
    let response: OutlookFetchResponse =
        serde_json::from_str(trimmed).map_err(|e| format!("invalid Outlook JSON: {e}"))?;
    Ok(normalize_response(response))
}

#[cfg(windows)]
fn error_response(message: impl Into<String>) -> OutlookFetchResponse {
    OutlookFetchResponse {
        status: "error".to_string(),
        emails: Vec::new(),
        message: Some(message.into()),
    }
}

#[cfg(not(windows))]
fn not_running_response() -> OutlookFetchResponse {
    OutlookFetchResponse {
        status: "outlook_not_running".to_string(),
        emails: Vec::new(),
        message: Some("Classic Outlook is not running".to_string()),
    }
}

#[cfg(windows)]
const FETCH_SCRIPT_TEMPLATE: &str = r##"
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$ErrorActionPreference = "Stop"
$hours = __HAVEN_HOURS__
try {
  $outlook = [Runtime.InteropServices.Marshal]::GetActiveObject("Outlook.Application")
} catch {
  Write-Output '{"status":"outlook_not_running","emails":[],"message":null}'
  exit 0
}
try {
  $ns = $outlook.GetNamespace("MAPI")
  $inbox = $ns.GetDefaultFolder(6)
  $since = (Get-Date).AddHours(-$hours)
  $items = $inbox.Items
  $items.Sort("[ReceivedTime]", $true)
  $emails = @()
  foreach ($item in $items) {
    if ($emails.Count -ge 150) { break }
    if ($null -eq $item) { continue }
    try {
    $entryId = [string]$item.EntryID
    if ([string]::IsNullOrWhiteSpace($entryId)) { continue }
    $received = $null
    try { $received = $item.ReceivedTime } catch { }
    if ($received -and $received -lt $since) { break }
    $hasCalendarAttachment = $false
    try {
      foreach ($att in @($item.Attachments)) {
        if ($att -and $att.FileName -like "*.ics") { $hasCalendarAttachment = $true }
      }
    } catch { }
    $bodyText = ""
    try { if ($item.Body) { $bodyText = [string]$item.Body } } catch { }
    if ($bodyText.Length -gt 8000) { $bodyText = $bodyText.Substring(0, 8000) }
    $receivedAt = ""
    try { if ($item.ReceivedTime) { $receivedAt = $item.ReceivedTime.ToUniversalTime().ToString("o") } } catch { }
    $senderEmail = $null
    try { if ($item.SenderEmailAddress) { $senderEmail = [string]$item.SenderEmailAddress } } catch { }
    $unread = $null
    try { if ($null -ne $item.UnRead) { $unread = [bool]$item.UnRead } } catch { }
    $conversationId = $null
    try { if ($item.ConversationID) { $conversationId = [string]$item.ConversationID } } catch { }
    $importance = 1
    try { $importance = [int]$item.Importance } catch { }
    $flagStatus = 0
    try { $flagStatus = [int]$item.FlagStatus } catch { }
    $emails += [PSCustomObject][ordered]@{
      entryId = $entryId
      conversationId = $conversationId
      unread = $unread
      messageClass = if ($item.MessageClass) { [string]$item.MessageClass } else { "" }
      senderName = if ($item.SenderName) { [string]$item.SenderName } else { "" }
      senderEmail = $senderEmail
      subject = if ($item.Subject) { [string]$item.Subject } else { "" }
      receivedAt = $receivedAt
      to = if ($item.To) { [string]$item.To } else { "" }
      cc = if ($item.CC) { [string]$item.CC } else { "" }
      importance = $importance
      flagStatus = $flagStatus
      hasCalendarAttachment = $hasCalendarAttachment
      bodyText = $bodyText
    }
    } catch { continue }
  }
  $result = [ordered]@{ status = "ok"; emails = @($emails); message = $null }
  $result | ConvertTo-Json -Depth 5 -Compress
} catch {
  $msg = $_.Exception.Message
  [ordered]@{ status = "error"; emails = @(); message = $msg } | ConvertTo-Json -Compress
}
"##;

#[cfg(windows)]
const OPEN_SCRIPT: &str = r##"
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$ErrorActionPreference = "Stop"
try {
  $outlook = [Runtime.InteropServices.Marshal]::GetActiveObject("Outlook.Application")
} catch {
  [Console]::Error.WriteLine("OUTLOOK_NOT_RUNNING")
  exit 1
}
try {
  $ns = $outlook.GetNamespace("MAPI")
  $ns.GetItemFromID($env:HAVEN_OUTLOOK_ENTRY_ID).Display()
} catch {
  [Console]::Error.WriteLine($_.Exception.Message)
  exit 1
}
"##;

#[cfg(windows)]
fn run_command_with_timeout(mut cmd: Command, timeout: Duration) -> Result<Output, String> {
    let mut child = cmd
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|err| format!("failed to run powershell: {err}"))?;

    let stdout_pipe = child.stdout.take();
    let stderr_pipe = child.stderr.take();
    let stdout_handle = std::thread::spawn(move || {
        let mut buf = Vec::new();
        if let Some(mut pipe) = stdout_pipe {
            let _ = pipe.read_to_end(&mut buf);
        }
        buf
    });
    let stderr_handle = std::thread::spawn(move || {
        let mut buf = Vec::new();
        if let Some(mut pipe) = stderr_pipe {
            let _ = pipe.read_to_end(&mut buf);
        }
        buf
    });

    let deadline = Instant::now() + timeout;
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) => {
                if Instant::now() >= deadline {
                    let _ = child.kill();
                    let _ = child.wait();
                    let _ = stdout_handle.join();
                    let _ = stderr_handle.join();
                    return Err("SUBPROCESS_TIMEOUT".to_string());
                }
                std::thread::sleep(Duration::from_millis(50));
            }
            Err(err) => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(format!("failed to wait for powershell: {err}"));
            }
        }
    };

    let stdout = stdout_handle.join().unwrap_or_default();
    let stderr = stderr_handle.join().unwrap_or_default();
    Ok(Output { status, stdout, stderr })
}

#[cfg(windows)]
fn run_fetch_outlook_emails(hours: u32) -> OutlookFetchResponse {
    let script = FETCH_SCRIPT_TEMPLATE.replace("__HAVEN_HOURS__", &hours.to_string());
    let mut cmd = Command::new("powershell.exe");
    cmd.args([
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        &script,
    ])
    .creation_flags(CREATE_NO_WINDOW);

    match run_command_with_timeout(cmd, SUBPROCESS_TIMEOUT) {
        Err(err) => error_response(err),
        Ok(output) if !output.status.success() => {
            let stderr = String::from_utf8_lossy(&output.stderr);
            error_response(format!(
                "powershell exited with {}: {}",
                output.status,
                stderr.trim()
            ))
        }
        Ok(output) => {
            let stdout = String::from_utf8_lossy(&output.stdout);
            match parse_fetch_response(&stdout) {
                Ok(response) => response,
                Err(err) => error_response(err),
            }
        }
    }
}

#[cfg(windows)]
fn run_open_outlook_email(entry_id: &str) -> Result<(), String> {
    let mut cmd = Command::new("powershell.exe");
    cmd.args([
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        OPEN_SCRIPT,
    ])
    .env("HAVEN_OUTLOOK_ENTRY_ID", entry_id)
    .creation_flags(CREATE_NO_WINDOW);

    match run_command_with_timeout(cmd, SUBPROCESS_TIMEOUT) {
        Err(err) => Err(err),
        Ok(output) if output.status.success() => Ok(()),
        Ok(output) => {
            let stderr = String::from_utf8_lossy(&output.stderr);
            if stderr.contains("OUTLOOK_NOT_RUNNING") {
                Err("OUTLOOK_NOT_RUNNING".to_string())
            } else if stderr.trim().is_empty() {
                Err(format!("powershell exited with {}", output.status))
            } else {
                Err(stderr.trim().to_string())
            }
        }
    }
}

#[tauri::command]
pub async fn fetch_outlook_emails(hours: u32) -> Result<OutlookFetchResponse, String> {
    let hours = clamp_hours(hours);

    #[cfg(windows)]
    {
        tauri::async_runtime::spawn_blocking(move || run_fetch_outlook_emails(hours))
            .await
            .map_err(|e| format!("outlook fetch task failed: {e}"))
    }

    #[cfg(not(windows))]
    {
        let _ = hours;
        Ok(not_running_response())
    }
}

#[tauri::command]
pub async fn open_outlook_email(entry_id: String) -> Result<(), String> {
    validate_entry_id(&entry_id)?;

    #[cfg(windows)]
    {
        tauri::async_runtime::spawn_blocking(move || run_open_outlook_email(&entry_id))
            .await
            .map_err(|e| format!("outlook open task failed: {e}"))?
    }

    #[cfg(not(windows))]
    {
        Err("OUTLOOK_NOT_RUNNING".to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validate_entry_id_accepts_hex_alphanumeric() {
        assert!(validate_entry_id("00000000A1B2C3").is_ok());
        assert!(validate_entry_id("abc123").is_ok());
    }

    #[test]
    fn validate_entry_id_rejects_empty_and_injection() {
        assert!(validate_entry_id("").is_err());
        assert!(validate_entry_id("abc'; Remove-Item x #").is_err());
        assert!(validate_entry_id("abc def").is_err());
        assert!(validate_entry_id("$(calc)").is_err());
        assert!(validate_entry_id(&"a".repeat(MAX_ENTRY_ID_LEN + 1)).is_err());
    }

    #[test]
    fn clamp_hours_bounds_and_default() {
        assert_eq!(clamp_hours(0), 48);
        assert_eq!(clamp_hours(1), 1);
        assert_eq!(clamp_hours(48), 48);
        assert_eq!(clamp_hours(168), 168);
        assert_eq!(clamp_hours(999), 168);
    }

    #[test]
    fn parse_outlook_not_running_without_message() {
        let parsed =
            parse_fetch_response(r#"{"status":"outlook_not_running","emails":[]}"#).unwrap();
        assert_eq!(parsed.status, "outlook_not_running");
        assert!(parsed.emails.is_empty());
        assert_eq!(parsed.message, None);
        let bom =
            parse_fetch_response("\u{feff}{\"status\":\"outlook_not_running\",\"emails\":[]}").unwrap();
        assert_eq!(bom.status, "outlook_not_running");
    }

    #[test]
    fn parse_single_email() {
        let json = r#"{
            "status": "ok",
            "emails": [{
                "entryId": "ABC123",
                "conversationId": "CONV1",
                "messageClass": "IPM.Note",
                "senderName": "Alice",
                "senderEmail": "alice@example.com",
                "subject": "Hello",
                "receivedAt": "2026-12-12T01:02:03.0000000Z",
                "to": "Bob",
                "cc": "",
                "importance": 2,
                "flagStatus": 1,
                "hasCalendarAttachment": true,
                "bodyText": "Body text"
            }],
            "message": null
        }"#;
        let parsed = parse_fetch_response(json).unwrap();
        assert_eq!(parsed.status, "ok");
        assert_eq!(parsed.emails.len(), 1);
        let email = &parsed.emails[0];
        assert_eq!(email.entry_id, "ABC123");
        assert_eq!(email.conversation_id.as_deref(), Some("CONV1"));
        assert_eq!(email.sender_email.as_deref(), Some("alice@example.com"));
        assert_eq!(email.importance, 2);
        assert_eq!(email.flag_status, 1);
        assert!(email.has_calendar_attachment);
        assert_eq!(email.body_text, "Body text");
    }

    #[test]
    fn truncate_body_limits_to_8000_chars() {
        let body = "é".repeat(8001);
        assert_eq!(truncate_body(&body).chars().count(), MAX_BODY_CHARS);
        assert_eq!(truncate_body("short"), "short");
    }
}
