---
task_id: T48_rust_agent_telemetry
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - src-tauri/src/agent_telemetry.rs
  - src-tauri/src/lib.rs
verification_command: cargo check --manifest-path src-tauri/Cargo.toml
---

# Task: Modul Rust `agent_telemetry.rs` (Pembaca `.tmp/`, Stale Guard PID Windows & Tail Log)

## 1. Tujuan
Menambahkan command Rust Tauri `get_agent_telemetry` yang mengadaptasi `tools/monitor_opencode.py` secara native untuk membaca telemetri `.tmp/` proyek terpilih dengan allowlist file ketat, retry file lock Windows, Stale Guard PID berbasis FFI `kernel32`, dan tail reader log maksimal 256 KB / 500 baris.

## 2. Referensi Konteks (Read-Only)
File berikut BOLEH dibaca oleh `worker-coder` dan `worker-tester` untuk mencocokkan signature, tipe data, dan pola kode eksisting, tetapi **DILARANG diedit**:
- `tools/monitor_opencode.py` — referensi sumber kebenaran struktur JSON `.tmp/agent_states.json`, `.tmp/live_status.json`, `.tmp/task_runs.json`, serta logika `is_pid_alive` dan `evaluate_stale_guard`.
- `src-tauri/src/lib.rs` — registrasi module & `invoke_handler`.
- `src-tauri/Cargo.toml` — dependency Rust (tanpa menambah crate baru).

## 3. Spesifikasi Teknis (Per File di `allowed_files`)

### `src-tauri/src/agent_telemetry.rs`
1. **Konstanta & Keamanan Path:**
   - `const DEFAULT_STALE_SEC: u64 = 45;`
   - `const DEFAULT_MAX_LOG_LINES: usize = 500;`
   - `const MAX_TAIL_BYTES: u64 = 256 * 1024;` (256 KB)
   - Allowlist file tetap di dalam `<canonical_project_path>/.tmp/`:
     `agent_states.json`, `live_status.json`, `task_runs.json`, `live_stream.log`, `last_run.log`.
   - Fungsi `resolve_tmp_dir(project_path: &str) -> Result<PathBuf, String>`: canonicalize `project_path`, pastikan `is_dir()`, lalu kembalikan `canonical.join(".tmp")`. Jangan pernah menerima nama file dari frontend.
2. **Ketahanan File Lock Windows (`read_file_with_retry` & `read_tail_lines`):**
   - `read_json_with_retry(path: &Path) -> Option<serde_json::Value>`: jika file tidak ada kembalikan `None`. Coba baca + parse JSON hingga 3 kali dengan jeda `25ms` jika terjadi IO error atau `serde_json` error (race saat dispatcher menulis).
   - `read_tail_lines(path: &Path, max_lines: usize) -> Vec<String>`: jika file tidak ada kembalikan `vec![]`. Retry 3x (25ms). Seek ke `file_len.saturating_sub(MAX_TAIL_BYTES)` agar file log puluhan MB tidak dibaca penuh ke RAM; jika seek > 0, buang baris pertama yang terpotong di tengah; konversi `String::from_utf8_lossy`, pecah `.lines()`, ambil `max_lines` baris terakhir.
3. **Stale Guard PID di Windows (`is_pid_alive(pid: u32) -> bool`):**
   - Jika `pid == 0`, kembalikan `false`.
   - Pada `#[cfg(windows)]`: deklarasikan FFI ringan `#[link(name = "kernel32")] unsafe extern "system"` untuk:
     - `OpenProcess(dwDesiredAccess: u32, bInheritHandle: i32, dwProcessId: u32) -> *mut std::ffi::c_void`
     - `GetExitCodeProcess(hProcess: *mut std::ffi::c_void, lpExitCode: *mut u32) -> i32`
     - `CloseHandle(hObject: *mut std::ffi::c_void) -> i32`
     - `GetLastError() -> u32`
   - Logika identik `monitor_opencode.py`:
     - `PROCESS_QUERY_LIMITED_INFORMATION = 0x1000`, `STILL_ACTIVE = 259`, `ERROR_ACCESS_DENIED = 5`.
     - Jika `handle.is_null()` -> kembalikan `GetLastError() == ERROR_ACCESS_DENIED`.
     - Jika valid -> panggil `GetExitCodeProcess`, selalu panggil `CloseHandle(handle)`, kembalikan `ok != 0 && exit_code == STILL_ACTIVE`.
   - Pada `#[cfg(not(windows))]`: kembalikan `Path::new(&format!("/proc/{pid}")).exists()`.
4. **Evaluasi Stale Guard:**
   - Ambil `meta = agent_states.get("meta")` (jika ada).
   - Cek `meta.running == true`:
     - Ambil `owner_pid = meta.get("owner_pid").and_then(|v| v.as_u64()).map(|v| v as u32)`.
     - Cek `pid_alive = owner_pid.map(is_pid_alive).unwrap_or(false)`.
     - Cek `heartbeat_age_sec`: hitung umur dari `mtime` file `agent_states.json` dibandingkan `SystemTime::now()` (akurat dan tidak butuh parser ISO-8601 eksternal; fallback `None` jika gagal).
     - Bangun `reasons`: jika `owner_pid.is_some() && !pid_alive` -> `"PID {pid} tidak aktif"`; jika `heartbeat_age_sec > stale_sec` -> `"heartbeat terhenti {age} dtk"`.
     - Jika `!reasons.is_empty()` -> `is_stale = true`, `stale_reason = Some(reasons.join(" • "))`.
5. **Struktur Output (`AgentTelemetryResponse`, `Serialize`, `#[serde(rename_all = "camelCase")]`):**
   - `has_tmp_dir: bool`
   - `has_telemetry: bool` (`agent_states.is_some() || live_status.is_some() || task_runs.is_some()`)
   - `is_running: bool` (`meta.running == true && !is_stale`)
   - `is_stale: bool`
   - `stale_reason: Option<String>`
   - `agent_states: Option<serde_json::Value>`
   - `live_status: Option<serde_json::Value>`
   - `task_runs: Option<serde_json::Value>`
   - `active_log_source: String` (`"live_stream"`, `"last_run"`, atau `"none"`)
   - `log_lines: Vec<String>` — jika `is_running`, baca `live_stream.log`; jika tidak running, baca `last_run.log` (fallback ke `live_stream.log` bila `last_run.log` tidak ada).
6. **Command Tauri:**
   - `#[tauri::command] pub async fn get_agent_telemetry(project_path: String, stale_sec: Option<u64>, max_log_lines: Option<usize>) -> Result<AgentTelemetryResponse, String>`
   - Jalankan di `tauri::async_runtime::spawn_blocking`. Jika `.tmp` tidak ada pada proyek yang valid, kembalikan `Ok(AgentTelemetryResponse { has_tmp_dir: false, has_telemetry: false, ..., active_log_source: "none", log_lines: vec![] })` (bukan `Err`).

### `src-tauri/src/lib.rs`
- Tambahkan `mod agent_telemetry;`.
- Daftarkan `agent_telemetry::get_agent_telemetry` di `tauri::generate_handler![...]`.

## 4. Batasan Ruang Lingkup (Out of Scope)
- Dilarang menambah dependency baru ke `src-tauri/Cargo.toml`.
- Dilarang membaca file di luar 5 nama file allowlist dalam `.tmp/`.
- Dilarang mengubah file `.tmp/` (murni read-only).

## 5. Acceptance Criteria (Checklist Audit `worker-tester`)
- [ ] **AC-1:** `agent_telemetry.rs` melakukan canonicalize `project_path` dan hanya membaca 5 file allowlist di `.tmp/` dengan retry 3x (25ms).
- [ ] **AC-2:** `is_pid_alive` di Windows memakai FFI `kernel32` (`OpenProcess` + `GetExitCodeProcess` + `CloseHandle`) dan `evaluate_stale_guard` menandai `is_stale` saat PID mati atau heartbeat melewati `stale_sec`.
- [ ] **AC-3:** Tail reader membatasi pembacaan hingga `256 KB` / `max_log_lines`, dan proyek tanpa folder `.tmp/` mengembalikan `Ok` dengan `has_tmp_dir: false` tanpa error.
- [ ] **AC-4:** `get_agent_telemetry` terdaftar di `src-tauri/src/lib.rs` dan `cargo check --manifest-path src-tauri/Cargo.toml` lulus dengan exit code `0`.
