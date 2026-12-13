---
task_id: T47_rust_git_projects
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - src-tauri/src/git_projects.rs
  - src-tauri/src/lib.rs
verification_command: cargo check --manifest-path src-tauri/Cargo.toml
---

# Task: Modul Rust `git_projects.rs` (Git Status Paralel + Fetch On-Demand Windowless)

## 1. Tujuan
Menambahkan dua command Rust Tauri (`get_git_repos_status` dan `fetch_git_repo`) untuk membaca status Git lokal secara paralel tanpa popup jendela console/kredensial di Windows, serta mendukung fetch remote on-demand per repo dengan pengaman timeout dan `.git/FETCH_HEAD` timestamp.

## 2. Referensi Konteks (Read-Only)
File berikut BOLEH dibaca oleh `worker-coder` dan `worker-tester` untuk mencocokkan signature, tipe data, dan pola kode eksisting, tetapi **DILARANG diedit**:
- `src-tauri/src/quota.rs` — pola `CREATE_NO_WINDOW` (`0x0800_0000`) dan `spawn_with_timeout` untuk menjalankan CLI eksternal tanpa jendela console di Windows.
- `src-tauri/src/lib.rs` — registrasi module & `invoke_handler`.
- `src-tauri/Cargo.toml` — dependency Rust (`tauri`, `serde`, `serde_json`). Tidak perlu tambah crate baru (gunakan `tauri::async_runtime` + `std::sync::Arc` / channel atau `tokio` dari `tauri::async_runtime` — cek ketersediaan, jika `tokio` tidak langsung di `Cargo.toml`, gunakan thread pool sederhana max 4 worker dengan `std::thread` atau `tauri::async_runtime::spawn_blocking` dibatasi `std::sync::Mutex`/chunk 4 agar zero dependency baru!).

## 3. Spesifikasi Teknis (Per File di `allowed_files`)

### `src-tauri/src/git_projects.rs`
1. **Konstanta & Helper Eksekusi Git:**
   - `const CREATE_NO_WINDOW: u32 = 0x0800_0000;`
   - `const LOCAL_GIT_TIMEOUT: Duration = Duration::from_secs(5);`
   - `const FETCH_GIT_TIMEOUT: Duration = Duration::from_secs(12);`
   - `const MAX_CONCURRENT_REPOS: usize = 4;`
   - Helper `run_git(repo_path: &Path, args: &[&str], timeout: Duration, extra_env: &[(&str, &str)]) -> Result<String, String>`:
     - Jalankan `Command::new("git").current_dir(repo_path).args(args).env("GIT_TERMINAL_PROMPT", "0")` + `extra_env`.
     - Pada `#[cfg(windows)]`, set `.creation_flags(CREATE_NO_WINDOW)`.
     - Terapkan timeout (pola pipe + `try_wait` loop 50ms seperti `quota.rs`, kill child saat melewati deadline).
     - Kembalikan `Ok(stdout)` jika `status.success()`, atau `Err(stderr_trimmed)`.
2. **Struktur Output (`Serialize`, `Clone`, `#[serde(rename_all = "camelCase")]`):**
   - `GitCommitInfo`: `{ hash: String, short_hash: String, subject: String, author: String, committed_at: String }`
   - `GitRepoStatus`:
     - `path: String`
     - `is_git_repo: bool`
     - `current_branch: String` (default `""` jika bukan repo; `"(detached)"` jika detached HEAD)
     - `local_branches: Vec<String>`
     - `ahead: u32`
     - `behind: u32`
     - `staged_count: u32`
     - `unstaged_count: u32`
     - `untracked_count: u32`
     - `is_dirty: bool`
     - `recent_commits: Vec<GitCommitInfo>`
     - `last_fetched_at: Option<String>` (ISO-8601 UTC atau epoch ms string — gunakan format ISO-8601 UTC `YYYY-MM-DDTHH:MM:SSZ` yang dihitung dari `SystemTime::UNIX_EPOCH` tanpa crate eksternal, atau `last_fetched_ms: Option<u64>`? Kunci: gunakan **`last_fetched_ms: Option<u64>`** agar 100% akurat tanpa perlu implementasi kalender manual di Rust, frontend format via `date-fns`!)
     - `error: Option<String>`
   - `GitFetchResult`:
     - `path: String`
     - `ok: bool`
     - `last_fetched_ms: Option<u64>`
     - `error: Option<String>`
3. **Logika Inspeksi 1 Repo (`inspect_repo(path_str: String) -> GitRepoStatus`):**
   - Validasi direktori ada. Cek apakah `.git` (folder atau file worktree) ada atau jalankan `git --no-optional-locks status --porcelain=v2 --branch`.
   - **Wajib `--no-optional-locks`** pada `git --no-optional-locks status --porcelain=v2 --branch` agar tidak pernah bentrok `.git/index.lock`.
   - Parse output `--porcelain=v2 --branch`:
     - `# branch.head <name>` -> `current_branch` (jika `(detached)`, simpan `"(detached)"`).
     - `# branch.ab +<ahead> -<behind>` -> `ahead`, `behind`.
     - Baris mulai dengan `1 ` atau `2 ` (ordinary/rename): karakter XY pada kolom ke-2 (`parts[1]`): char[0] != `.` -> `staged_count += 1`; char[1] != `.` -> `unstaged_count += 1`.
     - Baris mulai dengan `u ` (unmerged): `unstaged_count += 1`.
     - Baris mulai dengan `? ` (untracked): `untracked_count += 1`.
     - `is_dirty = staged_count + unstaged_count + untracked_count > 0`.
   - Jalankan `git --no-optional-locks for-each-ref --format=%(refname:short) refs/heads/` -> `local_branches`.
   - Jalankan `git --no-optional-locks log -n 5 --format=%H%x1f%h%x1f%s%x1f%an%x1f%cI` -> parse dengan separator `\x1f` menjadi `recent_commits` (jika repo baru belum ada commit, kembalikan `vec![]` tanpa error).
   - Baca `mtime` dari `<repo>/.git/FETCH_HEAD` (bila ada) sebagai `last_fetched_ms` (milliseconds sejak UNIX_EPOCH).
4. **Eksekusi Paralel (`get_git_repos_status`):**
   - `#[tauri::command] pub async fn get_git_repos_status(paths: Vec<String>) -> Result<Vec<GitRepoStatus>, String>`
   - Proses `paths` secara paralel dalam batch / worker pool dengan batas maksimal **4 repo serentak** (`MAX_CONCURRENT_REPOS`), pertahankan urutan hasil sesuai urutan `paths` input.
5. **Fetch On-Demand (`fetch_git_repo`):**
   - `#[tauri::command] pub async fn fetch_git_repo(path: String) -> Result<GitFetchResult, String>`
   - Jalankan di `spawn_blocking`: `git fetch --quiet` dengan `FETCH_GIT_TIMEOUT` (12s) dan `extra_env = &[("GCM_INTERACTIVE", "never")]` (plus `GIT_TERMINAL_PROMPT=0` & `CREATE_NO_WINDOW`).
   - Kembalikan `GitFetchResult` dengan `ok`, `last_fetched_ms` terbaru, dan `error` bila gagal/timeout.

### `src-tauri/src/lib.rs`
- Tambahkan `mod git_projects;`.
- Daftarkan `git_projects::get_git_repos_status` dan `git_projects::fetch_git_repo` di `tauri::generate_handler![...]`.

## 4. Batasan Ruang Lingkup (Out of Scope)
- Dilarang menambah dependency baru ke `src-tauri/Cargo.toml`.
- Dilarang menjalankan `git fetch` di dalam `get_git_repos_status`.
- Dilarang memodifikasi working tree repo (tidak ada `git add`, `commit`, `checkout`, `pull`, atau `reset`).

## 5. Acceptance Criteria (Checklist Audit `worker-tester`)
- [ ] **AC-1:** Semua eksekusi `git` memasang `CREATE_NO_WINDOW` (Windows), `GIT_TERMINAL_PROMPT=0`, dan timeout (`5s` lokal, `12s` fetch), serta `--no-optional-locks` pada command status/branch/log.
- [ ] **AC-2:** `get_git_repos_status` mengeksekusi inspeksi repo secara paralel dengan batas maks 4 repo serentak, mem-parse branch/ahead/behind/dirty/commits, dan membaca `mtime` `.git/FETCH_HEAD` ke `last_fetched_ms`.
- [ ] **AC-3:** `fetch_git_repo` memasang `GCM_INTERACTIVE=never` dan mengembalikan `GitFetchResult` terstruktur saat sukses maupun gagal/timeout.
- [ ] **AC-4:** Kedua command terdaftar di `src-tauri/src/lib.rs` dan `cargo check --manifest-path src-tauri/Cargo.toml` lulus dengan exit code `0`.
