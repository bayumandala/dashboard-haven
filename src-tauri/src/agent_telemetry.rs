use serde::Serialize;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

const DEFAULT_STALE_SEC: u64 = 45;
const DEFAULT_MAX_LOG_LINES: usize = 500;
const MAX_TAIL_BYTES: u64 = 256 * 1024;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentTelemetryResponse {
    pub has_tmp_dir: bool,
    pub has_telemetry: bool,
    pub is_running: bool,
    pub is_stale: bool,
    pub stale_reason: Option<String>,
    pub agent_states: Option<serde_json::Value>,
    pub live_status: Option<serde_json::Value>,
    pub task_runs: Option<serde_json::Value>,
    pub active_log_source: String,
    pub log_lines: Vec<String>,
}

fn resolve_tmp_dir(project_path: &str) -> Result<PathBuf, String> {
    let canonical = std::fs::canonicalize(project_path)
        .map_err(|e| format!("project_path tidak valid: {e}"))?;
    if !canonical.is_dir() {
        return Err("project_path bukan direktori".to_string());
    }
    Ok(canonical.join(".tmp"))
}

fn read_json_with_retry(path: &Path) -> Option<serde_json::Value> {
    if !path.is_file() {
        return None;
    }
    for attempt in 0..3 {
        match std::fs::read(path) {
            Ok(bytes) => match serde_json::from_slice::<serde_json::Value>(&bytes) {
                Ok(value) => return Some(value),
                Err(_) if attempt < 2 => std::thread::sleep(Duration::from_millis(25)),
                Err(_) => return None,
            },
            Err(_) if attempt < 2 => std::thread::sleep(Duration::from_millis(25)),
            Err(_) => return None,
        }
    }
    None
}

fn read_tail_lines(path: &Path, max_lines: usize) -> Vec<String> {
    if !path.is_file() {
        return vec![];
    }
    for attempt in 0..3 {
        let result = (|| -> std::io::Result<Vec<String>> {
            let mut file = std::fs::File::open(path)?;
            let file_len = file.metadata()?.len();
            let seek_offset = file_len.saturating_sub(MAX_TAIL_BYTES);
            if seek_offset > 0 {
                file.seek(SeekFrom::Start(seek_offset))?;
            }
            let mut bytes = Vec::new();
            file.read_to_end(&mut bytes)?;
            let text = String::from_utf8_lossy(&bytes);
            let mut lines: Vec<String> = text.lines().map(|l| l.to_string()).collect();
            if seek_offset > 0 && !lines.is_empty() {
                lines.remove(0);
            }
            if lines.len() > max_lines {
                lines = lines[lines.len() - max_lines..].to_vec();
            }
            Ok(lines)
        })();
        match result {
            Ok(lines) => return lines,
            Err(_) if attempt < 2 => std::thread::sleep(Duration::from_millis(25)),
            Err(_) => return vec![],
        }
    }
    vec![]
}

#[cfg(windows)]
fn is_pid_alive(pid: u32) -> bool {
    if pid == 0 {
        return false;
    }
    const PROCESS_QUERY_LIMITED_INFORMATION: u32 = 0x1000;
    const STILL_ACTIVE: u32 = 259;
    const ERROR_ACCESS_DENIED: u32 = 5;

    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn OpenProcess(
            dwDesiredAccess: u32,
            bInheritHandle: i32,
            dwProcessId: u32,
        ) -> *mut std::ffi::c_void;
        fn GetExitCodeProcess(
            hProcess: *mut std::ffi::c_void,
            lpExitCode: *mut u32,
        ) -> i32;
        fn CloseHandle(hObject: *mut std::ffi::c_void) -> i32;
        fn GetLastError() -> u32;
    }

    let handle = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid) };
    if handle.is_null() {
        return unsafe { GetLastError() } == ERROR_ACCESS_DENIED;
    }
    let mut exit_code: u32 = 0;
    let ok = unsafe { GetExitCodeProcess(handle, &mut exit_code) };
    unsafe {
        CloseHandle(handle);
    };
    ok != 0 && exit_code == STILL_ACTIVE
}

#[cfg(not(windows))]
fn is_pid_alive(pid: u32) -> bool {
    if pid == 0 {
        return false;
    }
    Path::new(&format!("/proc/{pid}")).exists()
}

fn evaluate_stale_guard(
    agent_states: Option<&serde_json::Value>,
    agent_states_path: &Path,
    stale_sec: u64,
) -> (bool, Option<String>) {
    let meta = agent_states.and_then(|v| v.get("meta"));
    if meta
        .and_then(|m| m.get("running"))
        .and_then(|v| v.as_bool())
        != Some(true)
    {
        return (false, None);
    }
    let owner_pid = meta
        .and_then(|m| m.get("owner_pid"))
        .and_then(|v| v.as_u64())
        .map(|v| v as u32);
    let pid_alive = owner_pid.map(is_pid_alive).unwrap_or(false);
    let heartbeat_age_sec = std::fs::metadata(agent_states_path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|mtime| SystemTime::now().duration_since(mtime).ok())
        .map(|d| d.as_secs());

    let mut reasons: Vec<String> = Vec::new();
    if let Some(pid) = owner_pid {
        if !pid_alive {
            reasons.push(format!("PID {pid} tidak aktif"));
        }
    }
    if let Some(age) = heartbeat_age_sec {
        if age > stale_sec {
            reasons.push(format!("heartbeat terhenti {age} dtk"));
        }
    }
    if reasons.is_empty() {
        (false, None)
    } else {
        (true, Some(reasons.join(" • ")))
    }
}

#[tauri::command]
pub async fn get_agent_telemetry(
    project_path: String,
    stale_sec: Option<u64>,
    max_log_lines: Option<usize>,
) -> Result<AgentTelemetryResponse, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let stale_sec = stale_sec.unwrap_or(DEFAULT_STALE_SEC);
        let max_log_lines = max_log_lines.unwrap_or(DEFAULT_MAX_LOG_LINES);
        let tmp_dir = resolve_tmp_dir(&project_path)?;
        if !tmp_dir.is_dir() {
            return Ok(AgentTelemetryResponse {
                has_tmp_dir: false,
                has_telemetry: false,
                is_running: false,
                is_stale: false,
                stale_reason: None,
                agent_states: None,
                live_status: None,
                task_runs: None,
                active_log_source: "none".to_string(),
                log_lines: vec![],
            });
        }

        let agent_states_path = tmp_dir.join("agent_states.json");
        let agent_states = read_json_with_retry(&agent_states_path);
        let live_status = read_json_with_retry(&tmp_dir.join("live_status.json"));
        let task_runs = read_json_with_retry(&tmp_dir.join("task_runs.json"));

        let (is_stale, stale_reason) =
            evaluate_stale_guard(agent_states.as_ref(), &agent_states_path, stale_sec);
        let meta_running = agent_states
            .as_ref()
            .and_then(|v| v.get("meta"))
            .and_then(|m| m.get("running"))
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        let is_running = meta_running && !is_stale;
        let has_telemetry =
            agent_states.is_some() || live_status.is_some() || task_runs.is_some();

        let live_stream_path = tmp_dir.join("live_stream.log");
        let last_run_path = tmp_dir.join("last_run.log");
        let (active_log_source, log_lines) = if is_running {
            if live_stream_path.is_file() {
                (
                    "live_stream".to_string(),
                    read_tail_lines(&live_stream_path, max_log_lines),
                )
            } else {
                ("none".to_string(), vec![])
            }
        } else if last_run_path.is_file() {
            (
                "last_run".to_string(),
                read_tail_lines(&last_run_path, max_log_lines),
            )
        } else if live_stream_path.is_file() {
            (
                "live_stream".to_string(),
                read_tail_lines(&live_stream_path, max_log_lines),
            )
        } else {
            ("none".to_string(), vec![])
        };

        Ok(AgentTelemetryResponse {
            has_tmp_dir: true,
            has_telemetry,
            is_running,
            is_stale,
            stale_reason,
            agent_states,
            live_status,
            task_runs,
            active_log_source,
            log_lines,
        })
    })
    .await
    .map_err(|e| e.to_string())?
}
