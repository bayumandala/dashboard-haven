use std::io::Read;
use std::path::PathBuf;
use std::process::{Command, Output, Stdio};
use std::time::{Duration, Instant};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

const CREATE_NO_WINDOW: u32 = 0x0800_0000;
const QUOTA_TIMEOUT: Duration = Duration::from_secs(20);

fn resolve_agy_bin() -> PathBuf {
    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        let candidate = PathBuf::from(local_app_data).join("agy").join("bin").join("agy.exe");
        if candidate.is_file() {
            return candidate;
        }
    }
    PathBuf::from("agy")
}

fn spawn_with_timeout(mut cmd: Command, timeout: Duration) -> Result<Output, std::io::Error> {
    let mut child = cmd.stdout(Stdio::piped()).stderr(Stdio::piped()).spawn()?;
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
        match child.try_wait()? {
            Some(status) => break status,
            None => {
                if Instant::now() >= deadline {
                    let _ = child.kill();
                    let _ = child.wait();
                    let _ = stdout_handle.join();
                    let _ = stderr_handle.join();
                    return Err(std::io::Error::new(
                        std::io::ErrorKind::TimedOut,
                        "agy CLI timed out",
                    ));
                }
                std::thread::sleep(Duration::from_millis(50));
            }
        }
    };

    let stdout = stdout_handle.join().unwrap_or_default();
    let stderr = stderr_handle.join().unwrap_or_default();
    Ok(Output { status, stdout, stderr })
}

fn run_agy_usage() -> Result<serde_json::Value, String> {
    let mut cmd = Command::new("agy");
    cmd.args(["-p", "/usage", "--output-format", "json"])
        .env("AGY_CLI_DISABLE_AUTO_UPDATE", "true");

    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);

    let output = match spawn_with_timeout(cmd, QUOTA_TIMEOUT) {
        Ok(out) => out,
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => {
            let fallback = resolve_agy_bin();
            let mut fb = Command::new(&fallback);
            fb.args(["-p", "/usage", "--output-format", "json"])
                .env("AGY_CLI_DISABLE_AUTO_UPDATE", "true");
            #[cfg(windows)]
            fb.creation_flags(CREATE_NO_WINDOW);
            spawn_with_timeout(fb, QUOTA_TIMEOUT).map_err(|e| format!("agy CLI failed: {e}"))?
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
