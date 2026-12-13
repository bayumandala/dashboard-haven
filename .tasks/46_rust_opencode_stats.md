---
task_id: T46_rust_opencode_stats
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - src-tauri/src/opencode_stats.rs
  - src-tauri/src/lib.rs
verification_command: cargo check --manifest-path src-tauri/Cargo.toml
---

# Task: Modul Rust `opencode_stats.rs` (Read-Only `opencode.db` + WAL Cache + Schema Drift)

## 1. Tujuan
Menambahkan command Rust Tauri `get_opencode_daily_stats` yang membaca statistik token dan biaya harian (7H/14H/30H) dari `opencode.db` lokal secara read-only menggunakan `sqlx`, dilengkapi optimasi cache berbasis `mtime`/ukuran `.db` dan `-wal` serta fallback otomatis untuk antisipasi schema drift.

## 2. Referensi Konteks (Read-Only)
File berikut BOLEH dibaca oleh `worker-coder` dan `worker-tester` untuk mencocokkan signature, tipe data, dan pola kode eksisting, tetapi **DILARANG diedit**:
- `src-tauri/Cargo.toml` — daftar dependency Rust (`sqlx` 0.8 dengan fitur `sqlite`, `runtime-tokio`; `serde`, `serde_json`, `tauri`). Jangan tambah crate baru.
- `src-tauri/src/lib.rs` — pola registrasi module, `.manage(...)`, dan `tauri::generate_handler![...]`.
- `src-tauri/src/runtime.rs` — contoh Tauri managed state dengan `Mutex`.

## 3. Spesifikasi Teknis (Per File di `allowed_files`)

### `src-tauri/src/opencode_stats.rs`
1. **Struktur Output (`Serialize`, `Clone`, `#[serde(rename_all = "camelCase")]`):**
   - `OpenCodeDailyPoint`:
     - `date: String` (`YYYY-MM-DD` lokal)
     - `total_tokens: i64` (`input + output + reasoning + cache_read + cache_write`)
     - `input_tokens: i64`
     - `output_tokens: i64`
     - `reasoning_tokens: i64`
     - `cache_read_tokens: i64`
     - `cache_write_tokens: i64`
     - `cost_usd: f64`
     - `message_count: i64`
   - `OpenCodeDailyStatsResponse`:
     - `status: String` — salah satu dari `"ok"`, `"missing"`, `"schema_unsupported"`, `"error"`
     - `db_path: Option<String>`
     - `schema_source: Option<String>` — salah satu dari `"session_message"`, `"session_v2"`, `"message"`
     - `days: Vec<OpenCodeDailyPoint>`
     - `error: Option<String>`
2. **State Cache (`OpenCodeStatsCache`):**
   - Struct managed state `pub struct OpenCodeStatsCache(Mutex<HashMap<(PathBuf, u32), CachedEntry>>)` dengan `Default`.
   - `FileStamp`: `(Option<SystemTime>, u64, Option<SystemTime>, u64)` berisi `(db_mtime, db_len, wal_mtime, wal_len)` dari `path` dan `<path>-wal` (dibuat dengan `format!("{}-wal", path.to_string_lossy())`).
   - Jika `FileStamp` cocok dengan cache untuk `(resolved_path, clamped_days)`, langsung kembalikan `CachedEntry.response.clone()` tanpa membuka SQLite.
3. **Resolusi Path `opencode.db`:**
   - Fungsi `resolve_opencode_db_path(override_path: Option<String>) -> Option<PathBuf>`:
     1. Jika `override_path` ada dan setelah `trim()` tidak kosong, gunakan path tersebut (meski tidak ada di disk, agar UI tahu path override yang tidak ditemukan).
     2. Jika tidak, cek kandidat berurutan dan kembalikan yang pertama `is_file()`:
        - `%USERPROFILE%\.local\share\opencode\opencode.db` (fallback `$HOME/.local/share/opencode/opencode.db`)
        - `%LOCALAPPDATA%\opencode\opencode.db`
        - `%APPDATA%\opencode\opencode.db`
     3. Jika tidak ada file yang ditemukan, kembalikan kandidat utama `%USERPROFILE%\.local\share\opencode\opencode.db` (jika `USERPROFILE` ada) atau `None`, lalu command mengembalikan `status: "missing"`, `days: vec![]`, `error: None`.
4. **Koneksi SQLite Read-Only (Aman WAL):**
   - Gunakan `sqlx::sqlite::{SqliteConnectOptions, SqliteConnection}` + `sqlx::Connection::connect_with(&opts)`.
   - Konfigurasi wajib: `.filename(&path).read_only(true).create_if_missing(false).busy_timeout(Duration::from_secs(3))`.
   - Pastikan koneksi ditutup setelah query (`let _ = conn.close().await;`).
5. **Deteksi Schema (`sqlite_master`) & Query Harian:**
   - Clamp `days` ke `1..=90` (default UI `7`, `14`, `30`).
   - Hitung batas waktu awal epoch ms lokal atau gunakan `date('now', 'localtime', ?)` di SQLite (`format!("-{} days", days.saturating_sub(1))`) agar zona waktu konsisten lokal.
   - Cek tabel yang tersedia di `SELECT name FROM sqlite_master WHERE type = 'table'`:
     - **Prioritas 1 — `session_message`:**
       Filter `type = 'assistant'` dan `date(time_created / 1000, 'unixepoch', 'localtime') >= date('now', 'localtime', ?)`.
       Ekstrak dengan `COALESCE(CAST(json_extract(data, '$.tokens.input') AS INTEGER), 0)`, `output`, `reasoning`, `cache.read`, `cache.write`, dan `COALESCE(CAST(json_extract(data, '$.cost') AS REAL), 0.0)`.
       Group by tanggal lokal, urut `ASC`.
     - **Prioritas 2 — `session_v2`:**
       Filter `date(time_created / 1000, 'unixepoch', 'localtime') >= date('now', 'localtime', ?)`.
       Sum kolom `tokens_input`, `tokens_output`, `tokens_reasoning`, `tokens_cache_read`, `tokens_cache_write`, `cost`, `COUNT(*)`.
     - **Prioritas 3 — `message` (legacy v1):**
       Filter `json_extract(data, '$.role') = 'assistant'` dan tanggal lokal >= cutoff, ekstrak JSON `$.tokens.*` & `$.cost`.
     - **Jika tidak ada satupun tabel di atas:** kembalikan `status: "schema_unsupported"`, `days: vec![]`, `schema_source: None`.
6. **Command Tauri:**
   - `#[tauri::command] pub async fn get_opencode_daily_stats(days: u32, override_path: Option<String>, cache: tauri::State<'_, OpenCodeStatsCache>) -> Result<OpenCodeDailyStatsResponse, String>`
   - Untuk error IO/SQLite, kembalikan `Ok(OpenCodeDailyStatsResponse { status: "error", ..., error: Some(msg) })` alih-alih panic, agar UI bisa menampilkan empty state bersih.

### `src-tauri/src/lib.rs`
- Tambahkan `mod opencode_stats;`.
- Daftarkan `.manage(opencode_stats::OpenCodeStatsCache::default())` di builder.
- Daftarkan `opencode_stats::get_opencode_daily_stats` di `tauri::generate_handler![...]`.

## 4. Batasan Ruang Lingkup (Out of Scope)
- Dilarang menambah dependency baru ke `src-tauri/Cargo.toml`.
- Dilarang menulis atau memodifikasi file `opencode.db`.
- Dilarang mengubah command Rust eksisting di `lib.rs`.

## 5. Acceptance Criteria (Checklist Audit `worker-tester`)
- [ ] **AC-1:** `opencode_stats.rs` membuka `opencode.db` dengan `read_only(true)`, `create_if_missing(false)`, dan `busy_timeout(Duration::from_secs(3))`.
- [ ] **AC-2:** Cache in-memory memeriksa `mtime` dan ukuran file `.db` sekaligus file `-wal`, dan melewati query ulang saat signature tidak berubah.
- [ ] **AC-3:** Introspect `sqlite_master` mendukung urutan fallback `session_message` -> `session_v2` -> `message`, serta mengembalikan status terstruktur `"missing"` / `"schema_unsupported"` / `"error"` tanpa panic.
- [ ] **AC-4:** `get_opencode_daily_stats` dan `OpenCodeStatsCache` terdaftar di `src-tauri/src/lib.rs`, dan `cargo check --manifest-path src-tauri/Cargo.toml` lulus dengan exit code `0`.
