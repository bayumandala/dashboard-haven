use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant, SystemTime};

#[cfg(windows)]
use std::os::windows::{io::AsRawHandle, process::CommandExt};

#[cfg(windows)]
struct JobGuard(*mut std::ffi::c_void);

#[cfg(windows)]
impl JobGuard {
    fn attach(child: &std::process::Child) -> Option<Self> {
        const JOB_OBJECT_EXTENDED_LIMIT_INFORMATION_CLASS: u32 = 9;
        const JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE: u32 = 0x0000_2000;

        #[repr(C)]
        #[derive(Default)]
        struct JobObjectBasicLimitInformation {
            per_process_user_time_limit: i64,
            per_job_user_time_limit: i64,
            limit_flags: u32,
            minimum_working_set_size: usize,
            maximum_working_set_size: usize,
            active_process_limit: u32,
            affinity: usize,
            priority_class: u32,
            scheduling_class: u32,
        }

        #[repr(C)]
        #[derive(Default)]
        struct IoCounters {
            read_operation_count: u64,
            write_operation_count: u64,
            other_operation_count: u64,
            read_transfer_count: u64,
            write_transfer_count: u64,
            other_transfer_count: u64,
        }

        #[repr(C)]
        #[derive(Default)]
        struct JobObjectExtendedLimitInformation {
            basic_limit_information: JobObjectBasicLimitInformation,
            io_info: IoCounters,
            process_memory_limit: usize,
            job_memory_limit: usize,
            peak_process_memory_used: usize,
            peak_job_memory_used: usize,
        }

        #[link(name = "kernel32")]
        unsafe extern "system" {
            fn CreateJobObjectW(
                lp_job_attributes: *const std::ffi::c_void,
                lp_name: *const u16,
            ) -> *mut std::ffi::c_void;
            fn SetInformationJobObject(
                h_job: *mut std::ffi::c_void,
                job_object_information_class: u32,
                lp_job_object_information: *const std::ffi::c_void,
                cb_job_object_information_length: u32,
            ) -> i32;
            fn AssignProcessToJobObject(
                h_job: *mut std::ffi::c_void,
                h_process: *mut std::ffi::c_void,
            ) -> i32;
            fn CloseHandle(h_object: *mut std::ffi::c_void) -> i32;
        }

        let job = unsafe { CreateJobObjectW(std::ptr::null(), std::ptr::null()) };
        if job.is_null() {
            return None;
        }

        let mut info = JobObjectExtendedLimitInformation::default();
        info.basic_limit_information.limit_flags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        let ok_set = unsafe {
            SetInformationJobObject(
                job,
                JOB_OBJECT_EXTENDED_LIMIT_INFORMATION_CLASS,
                (&info as *const JobObjectExtendedLimitInformation).cast(),
                std::mem::size_of::<JobObjectExtendedLimitInformation>() as u32,
            )
        };
        if ok_set == 0 {
            unsafe { CloseHandle(job) };
            return None;
        }

        let ok_assign = unsafe { AssignProcessToJobObject(job, child.as_raw_handle()) };
        if ok_assign == 0 {
            unsafe { CloseHandle(job) };
            return None;
        }

        Some(Self(job))
    }
}

#[cfg(windows)]
impl Drop for JobGuard {
    fn drop(&mut self) {
        #[link(name = "kernel32")]
        unsafe extern "system" {
            fn CloseHandle(h_object: *mut std::ffi::c_void) -> i32;
        }
        unsafe { CloseHandle(self.0) };
    }
}

const CREATE_NO_WINDOW: u32 = 0x0800_0000;
const LOCAL_GIT_TIMEOUT: Duration = Duration::from_secs(5);
const FETCH_GIT_TIMEOUT: Duration = Duration::from_secs(12);
const MAX_CONCURRENT_REPOS: usize = 4;

fn run_git(
    repo_path: &Path,
    args: &[&str],
    timeout: Duration,
    extra_env: &[(&str, &str)],
) -> Result<String, String> {
    let mut cmd = Command::new("git");
    cmd.current_dir(repo_path)
        .args(args)
        .env("GIT_TERMINAL_PROMPT", "0");
    for (key, value) in extra_env {
        cmd.env(key, value);
    }

    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);

    let mut child = cmd
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("failed to run git: {e}"))?;

    #[cfg(windows)]
    let job = JobGuard::attach(&child);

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
                    #[cfg(windows)]
                    let has_job = job.is_some();
                    #[cfg(windows)]
                    drop(job);
                    let _ = child.kill();
                    let _ = child.wait();
                    #[cfg(windows)]
                    if has_job {
                        let _ = stdout_handle.join();
                        let _ = stderr_handle.join();
                    }
                    return Err("git command timed out".to_string());
                }
                std::thread::sleep(Duration::from_millis(50));
            }
            Err(e) => {
                #[cfg(windows)]
                drop(job);
                let _ = child.kill();
                let _ = child.wait();
                return Err(format!("failed to wait for git: {e}"));
            }
        }
    };

    let stdout = stdout_handle.join().unwrap_or_default();
    let stderr = stderr_handle.join().unwrap_or_default();

    if status.success() {
        Ok(String::from_utf8_lossy(&stdout).into_owned())
    } else {
        let stderr_trimmed = String::from_utf8_lossy(&stderr).trim().to_string();
        if stderr_trimmed.is_empty() {
            Err(format!("git exited with {status}"))
        } else {
            Err(stderr_trimmed)
        }
    }
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitCommitInfo {
    pub hash: String,
    pub short_hash: String,
    pub subject: String,
    pub author: String,
    pub committed_at: String,
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitRepoStatus {
    pub path: String,
    pub is_git_repo: bool,
    pub current_branch: String,
    pub local_branches: Vec<String>,
    pub ahead: u32,
    pub behind: u32,
    pub staged_count: u32,
    pub unstaged_count: u32,
    pub untracked_count: u32,
    pub is_dirty: bool,
    pub recent_commits: Vec<GitCommitInfo>,
    pub total_commit_count: u32,
    pub latest_tag: Option<String>,
    pub commits_since_tag: u32,
    pub repo_size_bytes: u64,
    pub last_fetched_ms: Option<u64>,
    pub error: Option<String>,
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitFetchResult {
    pub path: String,
    pub ok: bool,
    pub last_fetched_ms: Option<u64>,
    pub error: Option<String>,
}

fn empty_status(path: String, error: Option<String>) -> GitRepoStatus {
    GitRepoStatus {
        path,
        is_git_repo: false,
        current_branch: String::new(),
        local_branches: Vec::new(),
        ahead: 0,
        behind: 0,
        staged_count: 0,
        unstaged_count: 0,
        untracked_count: 0,
        is_dirty: false,
        recent_commits: Vec::new(),
        total_commit_count: 0,
        latest_tag: None,
        commits_since_tag: 0,
        repo_size_bytes: 0,
        last_fetched_ms: None,
        error,
    }
}

fn read_last_fetched_ms(repo_path: &Path) -> Option<u64> {
    let git_path = repo_path.join(".git");
    let fetch_head: PathBuf = if git_path.is_file() {
        let content = std::fs::read_to_string(&git_path).ok()?;
        let gitdir_str = content.strip_prefix("gitdir:")?.trim();
        let gitdir = Path::new(gitdir_str);
        let resolved: PathBuf = if gitdir.is_absolute() {
            gitdir.to_path_buf()
        } else {
            repo_path.join(gitdir)
        };
        let direct = resolved.join("FETCH_HEAD");
        if direct.exists() {
            direct
        } else if let Ok(commondir) = std::fs::read_to_string(resolved.join("commondir")) {
            let common_path = Path::new(commondir.trim());
            let base: PathBuf = if common_path.is_absolute() {
                common_path.to_path_buf()
            } else {
                resolved.join(common_path)
            };
            base.join("FETCH_HEAD")
        } else {
            direct
        }
    } else {
        git_path.join("FETCH_HEAD")
    };

    let modified = std::fs::metadata(&fetch_head).ok()?.modified().ok()?;
    let duration: Duration = modified.duration_since(SystemTime::UNIX_EPOCH).ok()?;
    Some(duration.as_millis() as u64)
}

fn git_common_dir(repo_path: &Path) -> PathBuf {
    let git_path = repo_path.join(".git");
    if git_path.is_dir() {
        return git_path;
    }
    if let Ok(content) = std::fs::read_to_string(&git_path) {
        if let Some(value) = content.strip_prefix("gitdir:") {
            let gitdir = PathBuf::from(value.trim());
            let resolved = if gitdir.is_absolute() {
                gitdir
            } else {
                repo_path.join(gitdir)
            };
            if let Ok(commondir) = std::fs::read_to_string(resolved.join("commondir")) {
                let common_path = PathBuf::from(commondir.trim());
                return if common_path.is_absolute() {
                    common_path
                } else {
                    resolved.join(common_path)
                };
            }
            return resolved;
        }
    }
    git_path
}

fn dir_size_bytes(path: &Path) -> u64 {
    let mut total = 0u64;
    let mut stack = vec![path.to_path_buf()];
    while let Some(dir) = stack.pop() {
        let Ok(entries) = std::fs::read_dir(&dir) else {
            continue;
        };
        for entry in entries.flatten() {
            let Ok(file_type) = entry.file_type() else {
                continue;
            };
            if file_type.is_dir() {
                stack.push(entry.path());
            } else if file_type.is_file() {
                if let Ok(metadata) = entry.metadata() {
                    total += metadata.len();
                }
            }
        }
    }
    total
}

fn inspect_repo(path_str: String) -> GitRepoStatus {
    let repo_path = Path::new(&path_str);
    if !repo_path.is_dir() {
        return empty_status(
            path_str.clone(),
            Some(format!("path does not exist or is not a directory: {path_str}")),
        );
    }

    let has_git_marker = repo_path.join(".git").exists();
    let last_fetched_ms = read_last_fetched_ms(repo_path);

    let status_output = match run_git(repo_path, &["--no-optional-locks", "status", "--porcelain=v2", "--branch"], LOCAL_GIT_TIMEOUT, &[]) {
        Ok(output) => output,
        Err(e) => {
            let is_not_repo_err = e.to_ascii_lowercase().contains("not a git repository");
            let mut status = empty_status(path_str, Some(e));
            status.is_git_repo = has_git_marker && !is_not_repo_err;
            status.last_fetched_ms = last_fetched_ms;
            return status;
        }
    };

    let mut current_branch = String::new();
    let mut ahead: u32 = 0;
    let mut behind: u32 = 0;
    let mut staged_count: u32 = 0;
    let mut unstaged_count: u32 = 0;
    let mut untracked_count: u32 = 0;

    for line in status_output.lines() {
        if let Some(value) = line.strip_prefix("# branch.head ") {
            let value = value.trim();
            if value.starts_with("(detached") {
                current_branch = "(detached)".to_string();
            } else {
                current_branch = value.to_string();
            }
        } else if let Some(value) = line.strip_prefix("# branch.ab ") {
            for part in value.split_whitespace() {
                if let Some(num) = part.strip_prefix('+') {
                    ahead = num.parse().unwrap_or(0);
                } else if let Some(num) = part.strip_prefix('-') {
                    behind = num.parse().unwrap_or(0);
                }
            }
        } else if line.starts_with("1 ") || line.starts_with("2 ") {
            if let Some(xy) = line.split_whitespace().nth(1) {
                let mut chars = xy.chars();
                if let Some(staged) = chars.next() {
                    if staged != '.' {
                        staged_count += 1;
                    }
                }
                if let Some(unstaged) = chars.next() {
                    if unstaged != '.' {
                        unstaged_count += 1;
                    }
                }
            }
        } else if line.starts_with("u ") {
            unstaged_count += 1;
        } else if line.starts_with("? ") {
            untracked_count += 1;
        }
    }

    let is_dirty = staged_count + unstaged_count + untracked_count > 0;

    let local_branches: Vec<String> = run_git(repo_path, &["--no-optional-locks", "for-each-ref", "--format=%(refname:short)", "refs/heads/"], LOCAL_GIT_TIMEOUT, &[])
    .map(|output| {
        output
            .lines()
            .map(|line| line.trim().to_string())
            .filter(|line| !line.is_empty())
            .collect()
    })
    .unwrap_or_default();

    let recent_commits: Vec<GitCommitInfo> = run_git(repo_path, &["--no-optional-locks", "log", "-n", "5", "--format=%H%x1f%h%x1f%s%x1f%an%x1f%cI"], LOCAL_GIT_TIMEOUT, &[])
    .map(|output| {
        output
            .lines()
            .filter_map(|line| {
                let parts: Vec<&str> = line.split('\x1f').collect();
                if parts.len() < 5 {
                    return None;
                }
                Some(GitCommitInfo {
                    hash: parts[0].to_string(),
                    short_hash: parts[1].to_string(),
                    subject: parts[2].to_string(),
                    author: parts[3].to_string(),
                    committed_at: parts[4].to_string(),
                })
            })
            .collect()
    })
    .unwrap_or_default();

    let total_commit_count: u32 = run_git(repo_path, &["--no-optional-locks", "rev-list", "--count", "HEAD"], LOCAL_GIT_TIMEOUT, &[])
        .ok()
        .and_then(|output| output.trim().parse().ok())
        .unwrap_or(0);

    let latest_tag: Option<String> = run_git(repo_path, &["--no-optional-locks", "describe", "--tags", "--abbrev=0", "HEAD"], LOCAL_GIT_TIMEOUT, &[])
        .ok()
        .map(|output| output.trim().to_string())
        .filter(|tag| !tag.is_empty());

    let commits_since_tag: u32 = match &latest_tag {
        Some(tag) => {
            let range = format!("{tag}..HEAD");
            run_git(repo_path, &["--no-optional-locks", "rev-list", "--count", &range], LOCAL_GIT_TIMEOUT, &[])
                .ok()
                .and_then(|output| output.trim().parse().ok())
                .unwrap_or(0)
        }
        None => 0,
    };

    let repo_size_bytes = dir_size_bytes(&git_common_dir(repo_path));

    GitRepoStatus {
        path: path_str,
        is_git_repo: true,
        current_branch,
        local_branches,
        ahead,
        behind,
        staged_count,
        unstaged_count,
        untracked_count,
        is_dirty,
        recent_commits,
        total_commit_count,
        latest_tag,
        commits_since_tag,
        repo_size_bytes,
        last_fetched_ms,
        error: None,
    }
}

#[tauri::command]
pub async fn get_git_repos_status(paths: Vec<String>) -> Result<Vec<GitRepoStatus>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut results: Vec<GitRepoStatus> = Vec::with_capacity(paths.len());
        for chunk in paths.chunks(MAX_CONCURRENT_REPOS) {
            let chunk_results: Vec<GitRepoStatus> = std::thread::scope(|scope| {
                let handles: Vec<_> = chunk
                    .iter()
                    .map(|path| {
                        let path_clone = path.clone();
                        scope.spawn(move || inspect_repo(path_clone))
                    })
                    .collect();
                handles
                    .into_iter()
                    .zip(chunk.iter())
                    .map(|(handle, path)| {
                        handle.join().unwrap_or_else(|_| {
                            empty_status(
                                path.clone(),
                                Some("failed to inspect repo".to_string()),
                            )
                        })
                    })
                    .collect()
            });
            results.extend(chunk_results);
        }
        results
    })
    .await
    .map_err(|e| format!("git status task failed: {e}"))
}

#[tauri::command]
pub async fn fetch_git_repo(path: String) -> Result<GitFetchResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        if path.trim().is_empty() {
            return GitFetchResult {
                path,
                ok: false,
                last_fetched_ms: None,
                error: Some("path kosong".to_string()),
            };
        }
        let repo_path = Path::new(&path);
        if !repo_path.is_dir() {
            return GitFetchResult {
                path,
                ok: false,
                last_fetched_ms: None,
                error: Some("path bukan direktori".to_string()),
            };
        }
        match run_git(repo_path, &["fetch", "--quiet"], FETCH_GIT_TIMEOUT, &[("GCM_INTERACTIVE", "never")]) {
            Ok(_) => GitFetchResult {
                path: path.clone(),
                ok: true,
                last_fetched_ms: read_last_fetched_ms(repo_path),
                error: None,
            },
            Err(e) => GitFetchResult {
                path: path.clone(),
                ok: false,
                last_fetched_ms: read_last_fetched_ms(repo_path),
                error: Some(e),
            },
        }
    })
    .await
    .map_err(|e| format!("fetch task failed: {e}"))
}

#[cfg(all(test, windows))]
mod tests {
    use super::{CREATE_NO_WINDOW, JobGuard};
    use std::os::windows::process::CommandExt;
    use std::process::{Command, Stdio};
    use std::time::{Duration, Instant};

    #[test]
    fn job_guard_attaches_and_terminates_child_on_drop() {
        let started = Instant::now();
        let mut child = Command::new("cmd")
            .args(["/C", "ping -n 6 127.0.0.1 >nul"])
            .creation_flags(CREATE_NO_WINDOW)
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .expect("spawn cmd");
        let job = JobGuard::attach(&child).expect("attach JobGuard");
        drop(job);
        let _ = child.wait().expect("wait child");
        assert!(started.elapsed() < Duration::from_secs(2));
    }
}
