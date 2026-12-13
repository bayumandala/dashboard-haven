---
task_id: T56_rust_activity_heatmap
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - src-tauri/src/opencode_stats.rs
  - src-tauri/src/activity_heatmap.rs
  - src-tauri/src/lib.rs
verification_command: cargo test --manifest-path src-tauri/Cargo.toml
---

# Task: Backend Rust `activity_heatmap.rs` (AGY Incremental Scan + Unified SQLite Cache)

## 1. Tujuan
Mengimplementasikan command Tauri `get_agent_activity_heatmap` di Rust yang mengagregasi aktivitas harian 52 minggu terakhir dari 3 sumber (OpenCode `opencode.db`, Haven `.tmp/task_runs.json` lintas semua proyek terdaftar di `agent_projects`, dan AGY `transcript.jsonl` dengan scan inkremental berbasis `mtime`+`size` serta fallback `agy_quota_snapshots`), menyimpannya ke tabel `agent_activity_daily` dan `agy_transcript_scan_state` di `haven.db` (WAL + `busy_timeout`), dan mengembalikannya dalam satu panggilan IPC.

## 2. Referensi Konteks (Read-Only)
File berikut BOLEH dibaca oleh `worker-coder` dan `worker-tester` untuk mencocokkan signature, tipe data, dan pola kode eksisting, tetapi **DILARANG diedit**:
- `src-tauri/src/paths.rs` — `paths::db_path(&app)` untuk mendapatkan path `haven.db`.
- `src-tauri/src/agent_telemetry.rs` — contoh `parse_iso_to_epoch_sec` dan `days_from_civil` serta struktur pembacaan `.tmp/task_runs.json`.
- `src/db/migrations/004_agent_dashboard.sql` — skema tabel `agent_projects` dan `agy_quota_snapshots`.
- `src/db/migrations/005_agent_activity_heatmap.sql` — skema tabel `agent_activity_daily` dan `agy_transcript_scan_state`.
- `src-tauri/Cargo.toml` — dependensi yang tersedia (`sqlx`, `serde`, `serde_json`, `tauri`). Jangan tambah crate baru.

## 3. Spesifikasi Teknis (Per File di `allowed_files`)

### `src-tauri/src/opencode_stats.rs`
- Ubah visibilitas `fn resolve_opencode_db_path(override_path: Option<String>) -> Option<PathBuf>` menjadi `pub(crate) fn resolve_opencode_db_path(...)`.
- Ubah visibilitas `async fn fetch_daily_stats(path: &Path, days: u32) -> Result<OpenCodeDailyStatsResponse, String>` menjadi `pub(crate) async fn fetch_daily_stats(...)`.
- Jangan ubah perilaku atau signature publik `get_opencode_daily_stats`.

### `src-tauri/src/activity_heatmap.rs`
Buat modul baru dengan spesifikasi berikut:
1. **Struct respons (Serialize, `#[serde(rename_all = "camelCase")]`):**
   - `ActivityHeatmapDay`:
     - `date: String` (`YYYY-MM-DD`, waktu lokal)
     - `opencode_messages: i64`
     - `opencode_tokens: i64`
     - `opencode_cost: f64`
     - `haven_tasks: i64`
     - `agy_steps: i64`
     - `agy_fallback_used: bool`
   - `ActivityHeatmapResponse`:
     - `days: Vec<ActivityHeatmapDay>` (terurut `date ASC`, mencakup seluruh baris dalam rentang 371 hari terakhir / 52 minggu + buffer minggu berjalan)
     - `agy_source: String` (`"transcripts"` | `"quota_fallback"` | `"none"`)
     - `opencode_status: String` (`"ok"` | `"missing"` | `"schema_unsupported"` | `"error"`)
     - `projects_scanned: usize`
     - `updated_at: String` (ISO-8601 UTC atau timestamp lokal konsisten)

2. **Koneksi SQLite Haven (`haven.db`):**
   - Buka `SqliteConnectOptions::new().filename(&db_path).create_if_missing(false).busy_timeout(Duration::from_secs(5))` dan jalankan `PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;` (jangan gagal bila `journal_mode` sudah WAL).
   - Pastikan tabel `agent_activity_daily` dan `agy_transcript_scan_state` ada (`CREATE TABLE IF NOT EXISTS ...` defensif yang identik dengan migrasi `005` agar aman walau dipanggil sebelum migrasi selesai atau di unit test).
   - Ambil offset zona waktu lokal (detik) dari SQLite via `SELECT CAST(strftime('%s', 'now', 'localtime') - strftime('%s', 'now') AS INTEGER)` (fallback `0` jika gagal), serta tanggal hari ini (`today_key`) dan kemarin (`yesterday_key`) via `SELECT date('now', 'localtime'), date('now', 'localtime', '-1 day'), date('now', 'localtime', '-370 days')`.

3. **Sumber 1 — OpenCode (`opencode.db`):**
   - Panggil `opencode_stats::resolve_opencode_db_path(opencode_override_path)`.
   - Jika file ada, panggil `opencode_stats::fetch_daily_stats(&path, 371).await`.
   - Kumpulkan map `date -> (message_count, total_tokens, cost_usd)`. Jika file tidak ada atau error, jangan gagalkan seluruh command—catat `opencode_status` dan lanjutkan dengan map kosong (data historis lama di `agent_activity_daily` tetap dipertahankan).

4. **Sumber 2 — Haven Orchestration (`.tmp/task_runs.json` lintas semua `agent_projects`):**
   - Query `SELECT path FROM agent_projects` dari `haven.db`.
   - Untuk tiap path proyek, baca `<path>/.tmp/task_runs.json` (lewati jika tidak ada, > 2MB, atau JSON tidak valid).
   - Format `task_runs.json` adalah objek `{ "<task_file>": { "finished_at": ..., "started_at": ..., ... } }`.
   - Ambil timestamp `finished_at` (fallback `started_at`), konversi ISO-8601 ke epoch detik lalu tambah `local_offset_sec` untuk mendapatkan tanggal lokal `YYYY-MM-DD`.
   - Hitung jumlah task per tanggal lokal lintas semua proyek (`projects_scanned` = jumlah proyek yang punya `.tmp/task_runs.json` terbaca).

5. **Sumber 3 — AGY (`transcript.jsonl` inkremental + fallback `agy_quota_snapshots`):**
   - Resolusi direktori `brain`: gunakan `agy_base_override_path` bila diisi, else `%USERPROFILE%\.gemini\antigravity\brain` (fallback `HOME/.gemini/antigravity/brain`).
   - **Jalur utama (`agy_source = "transcripts"`):** jika direktori `brain` ada:
     - Muat state lama dari `agy_transcript_scan_state`: `HashMap<conversation_id, (mtime_ms, file_size, daily_counts_json)>`.
     - Iterasi subdirektori langsung di `brain/<conv_id>/.system_generated/logs/transcript.jsonl`.
     - Untuk tiap file yang ada, cek `mtime_ms` (milidetik sejak UNIX_EPOCH) dan `file_size`:
       - Jika sama persis dengan state di DB: gunakan `daily_counts_json` yang tersimpan (tanpa membuka/parsing file).
       - Jika baru atau berubah: baca file per baris (`BufReader`), parse setiap baris JSON untuk field `created_at` (string ISO-8601), konversi ke tanggal lokal `YYYY-MM-DD` (abaikan baris korup/tanpa `created_at`), hitung jumlah step per tanggal, lalu `INSERT OR REPLACE INTO agy_transcript_scan_state`.
     - Hapus entri di `agy_transcript_scan_state` untuk `conversation_id` yang filenya sudah tidak ada di disk.
     - Agregasikan seluruh `daily_counts` dari semua percakapan aktif menjadi `HashMap<date, i64>` (`agy_steps`).
   - **Jalur fallback (`agy_source = "quota_fallback"`):** HANYA jika direktori `brain` tidak ada/tidak ditemukan:
     - Query `agy_quota_snapshots` dari `haven.db` (urut `model_group, window_label, recorded_at ASC`).
     - Untuk tiap seri `(model_group, window_label)`, hitung delta penurunan `prev.remaining_pct - curr.remaining_pct` saat nilai turun (`> 0`, abaikan lonjakan reset kuota).
     - Konversi total penurunan persentase harian menjadi estimasi `agy_steps = total_drop_pct * 2` (setara 1 poin skor per 1% penurunan), dan tandai `agy_fallback_used = 1` pada hari tersebut.
     - Jika tidak ada data snapshot juga, set `agy_source = "none"`.

6. **Upsert ke `agent_activity_daily` (Pertahankan Histori + Re-Upsert H-0 & H-1):**
   - Kumpulkan gabungan semua tanggal dari ketiga sumber + `[today_key, yesterday_key]`.
   - Untuk tanggal **H-0 (`today_key`) dan H-1 (`yesterday_key`)**: selalu upsert nilai terbaru dari hasil scan saat ini (termasuk bila salah satu sumber bernilai `0` pada hari itu, kecuali bila sumber eksternalnya berstatus `missing`/`error` maka jangan timpa nilai lama menjadi 0).
   - Untuk tanggal **historis (< H-1)**: upsert dengan aturan **jangan menimpa data historis yang sudah tersimpan menjadi lebih kecil** jika sumber eksternal dibersihkan (`MAX(existing, new)` untuk `opencode_*` dan `haven_tasks`, sedangkan `agy_steps` mengikuti hasil scan AGY bila `agy_source == "transcripts"`).
   - Query balik `SELECT date, opencode_messages, opencode_tokens, opencode_cost, haven_tasks, agy_steps, agy_fallback_used FROM agent_activity_daily WHERE date >= ? ORDER BY date ASC` dengan batas `cutoff_370_days` (mencakup 371 hari inklusif).

7. **Command Tauri & Fungsi Inti Testable:**
   - Pisahkan logika inti ke fungsi `pub(crate) async fn refresh_and_load_heatmap(haven_db_path: &Path, opencode_override_path: Option<String>, agy_brain_override: Option<PathBuf>) -> Result<ActivityHeatmapResponse, String>` agar mudah diuji unit test dengan tempdir SQLite.
   - Command publik:
     ```rust
     #[tauri::command]
     pub async fn get_agent_activity_heatmap(
         app: tauri::AppHandle,
         opencode_override_path: Option<String>,
     ) -> Result<ActivityHeatmapResponse, String>
     ```

8. **Unit Tests (`#[cfg(test)] mod tests`):**
   - `parses_iso_to_local_date`: uji konversi ISO UTC ke tanggal lokal dengan offset `+08:00` (termasuk perpindahan hari lintas tengah malam).
   - `incremental_transcript_scan_skips_unchanged_and_updates_modified`: buat tempdir `brain/<conv_id>/.system_generated/logs/transcript.jsonl` + SQLite temp DB; pastikan scan pertama mencatat step per hari, scan kedua memakai cache, dan modifikasi file memperbarui agregasi.
   - `aggregates_haven_task_runs_and_preserves_history`: uji pembacaan `task_runs.json`, lalu hapus file `.tmp/task_runs.json` dan jalankan ulang — pastikan tanggal historis (< H-1) tetap tersimpan di `agent_activity_daily` sedangkan H-0/H-1 ter-update.
   - `falls_back_to_agy_quota_snapshots_when_brain_missing`: uji saat direktori `brain` tidak ada, delta penurunan `agy_quota_snapshots` (dengan satu kali reset naik 20 -> 100 diabaikan) menghasilkan `agy_source == "quota_fallback"` dan `agy_fallback_used == true`.

### `src-tauri/src/lib.rs`
- Tambahkan `mod activity_heatmap;`.
- Daftarkan `activity_heatmap::get_agent_activity_heatmap` di `tauri::generate_handler![...]`.

## 4. Batasan Ruang Lingkup (Out of Scope)
- Dilarang membuat, mengubah, atau menghapus file di luar `allowed_files`.
- Dilarang menambah crate baru di `Cargo.toml`.
- Jangan ubah perilaku endpoint `get_opencode_daily_stats` atau `get_agent_telemetry`.

## 5. Acceptance Criteria (Checklist Audit `worker-tester`)
- [ ] **AC-1:** `opencode_stats.rs` mengekspos `resolve_opencode_db_path` dan `fetch_daily_stats` sebagai `pub(crate)` tanpa mengubah perilaku `get_opencode_daily_stats`.
- [ ] **AC-2:** `activity_heatmap.rs` mengimplementasikan `get_agent_activity_heatmap` yang menulis cache terpadu ke `haven.db` (`WAL` + `busy_timeout`), melakukan scan inkremental `transcript.jsonl` berbasis `mtime`+`size`, fallback ke `agy_quota_snapshots` bila folder `brain` tidak ada, mengagregasi `opencode.db` (371 hari) dan `.tmp/task_runs.json` seluruh proyek di `agent_projects`, serta mempertahankan data historis dan selalu re-upsert H-0/H-1.
- [ ] **AC-3:** `activity_heatmap::get_agent_activity_heatmap` terdaftar di `src-tauri/src/lib.rs`.
- [ ] **AC-4:** Seluruh unit test Rust (`cargo test --manifest-path src-tauri/Cargo.toml`) lulus dengan exit code `0` tanpa warning error atau skip test.
