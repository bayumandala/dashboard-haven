use std::path::PathBuf;
use std::process::Command;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

const CREATE_NO_WINDOW: u32 = 0x0800_0000;

fn resolve_agy_bin() -> PathBuf {
    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        let candidate = PathBuf::from(local_app_data).join("agy").join("bin").join("agy.exe");
        if candidate.is_file() {
            return candidate;
        }
    }
    PathBuf::from("agy")
}

fn run_agy_usage() -> Result<serde_json::Value, String> {
    let mut cmd = Command::new("agy");
    cmd.args(["-p", "/usage", "--output-format", "json"])
        .env("AGY_CLI_DISABLE_AUTO_UPDATE", "true");

    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);

    let output = match cmd.output() {
        Ok(out) => out,
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => {
            let fallback = resolve_agy_bin();
            let mut fb = Command::new(&fallback);
            fb.args(["-p", "/usage", "--output-format", "json"])
                .env("AGY_CLI_DISABLE_AUTO_UPDATE", "true");
            #[cfg(windows)]
            fb.creation_flags(CREATE_NO_WINDOW);
            fb.output().map_err(|e| format!("agy CLI not found: {e}"))?
        }
        Err(err) => return Err(format!("failed to run agy CLI: {err}")),
    };

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!("agy CLI exited with {}: {}", output.status, stderr.trim()));
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    serde_json::from_str(stdout.trim()).map_err(|e| format!("invalid agy JSON: {e}"))
}

// shortcut: uses agy CLI only; does not probe local language_server ports
#[tauri::command]
pub async fn get_agy_quota() -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(run_agy_usage)
        .await
        .map_err(|e| format!("quota task failed: {e}"))?
}
