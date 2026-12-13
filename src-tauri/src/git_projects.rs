use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant, SystemTime};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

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
                    // Detach pipe reader threads so a grandchild holding stdout/stderr cannot block past deadline.
                    return Err("git command timed out".to_string());
                }
                std::thread::sleep(Duration::from_millis(50));
            }
            Err(e) => {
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
        let repo_path = Path::new(&path);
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
