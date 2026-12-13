---
task_id: T14
title: "Step 1.5d — Data Safety: Backup VACUUM INTO, Export JSON & Sync Hub"
depends_on:
  - T13
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "package.json"
  - "package-lock.json"
  - "src-tauri/Cargo.toml"
  - "src-tauri/Cargo.lock"
  - "src-tauri/src/lib.rs"
  - "src-tauri/src/backup.rs"
  - "src-tauri/capabilities/default.json"
  - "src/types/ipc.ts"
  - "src/types/integrations.ts"
  - "src/integrations/calendar/CalendarProvider.ts"
  - "src/integrations/email/EmailProvider.ts"
  - "src/integrations/syncRegistry.ts"
  - "src/db/repos/exportRepo.ts"
  - "src/db/migrate.ts"
  - "src/lib/syncIndicator.ts"
  - "src/lib/syncIndicator.test.ts"
  - "src/features/sync/backupService.ts"
  - "src/features/sync/useAutoBackup.ts"
  - "src/features/sync/exportJson.ts"
  - "src/features/sync/SyncHubPopover.tsx"
  - "src/features/settings/BackupSection.tsx"
  - "src/features/settings/sections.ts"
  - "src/components/layout/SyncButton.tsx"
  - "src/app/AppShell.tsx"
verification_command: "npm run typecheck && npm run test && cargo test --manifest-path src-tauri/Cargo.toml && cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings"
---

## 1. Tujuan Mikro
Membangun Data Safety lengkap: backup SQLite konsisten berbasis `VACUUM INTO` (atomic tmp + `integrity_check` + rename + rotasi 7 snapshot harian), auto-backup harian, Export JSON seluruh 10 tabel, popover Unified Sync & Health Hub pada `[☁]` dengan indikator warna, pengaturan Backup di Settings, backup pra-migrasi, serta stub kontrak integrasi M2. (Restore 1-klik tetap di M3 — kontrak tipe saja di M1.)

## 2. Konteks & Referensi (Read-Only)
- `plan_m0_m1.md` (Open Question #2, §1.5 CAUTION `libsqlite3-sys`, §4.3, §4.4, §5.2, §5.3, §5.5, §6 Step 1.5d) — Diagram sequence `VACUUM INTO`, kode error backup, kontrak M2 stub, aturan indikator, dan capability dialog/fs.
- `src-tauri/Cargo.toml`, `src/db/migrate.ts`, `src/components/layout/SyncButton.tsx`, `src/features/settings/sections.ts` — File yang dimodifikasi.

## 3. Instruksi Implementasi Detail
1. **Instal paket Step 1.5d:**
   - `npm install @tauri-apps/plugin-dialog @tauri-apps/plugin-fs`
   - `cargo add tauri-plugin-dialog tauri-plugin-fs --manifest-path src-tauri/Cargo.toml`
   - `cargo add sqlx@0.8 --no-default-features --features sqlite,runtime-tokio --manifest-path src-tauri/Cargo.toml`
   - **Wajib cek** `cargo tree -i libsqlite3-sys --manifest-path src-tauri/Cargo.toml`: pastikan hanya ada **satu** versi `libsqlite3-sys` agar versi `sqlx` cocok mayor-minor dengan `tauri-plugin-sql`.
2. **Rust (`src-tauri/src/backup.rs`, `lib.rs`, `capabilities/default.json`):**
   - `backup.rs`:
     - `pub const BACKUP_PREFIX: &str = "haven_backup_";`
     - `pub fn is_valid_date_stamp(s: &str) -> bool` (persis 10 char `YYYY-MM-DD`, digit + tanda `-`).
     - `pub fn select_files_to_delete(names: &[String], keep: usize) -> Vec<String>` (hanya file persis cocok `haven_backup_YYYY-MM-DD.db`, urut desc, sisakan `keep`, kembalikan sisanya; file asing & `.tmp.db` tidak disentuh).
     - `#[tauri::command] pub async fn backup_database(app: AppHandle, dest_dir: String, date_stamp: String, keep: u32) -> Result<BackupResult, String>`:
       - Validasi `date_stamp` (`INVALID_DATE`). Jika `dest_dir` adalah `<dataDir>\pre-migration`, buat folder dengan `create_dir_all`; selain itu cek `dest_dir` ada (`BACKUP_DIR_NOT_FOUND`).
       - Hapus `haven_backup_<date>.tmp.db` jika ada.
       - Buka koneksi `sqlx::sqlite::SqliteConnectOptions::new().filename(db_path).create_if_missing(false)` → `VACUUM INTO ?1` ke tmp (`VACUUM_FAILED:<msg>`).
       - Buka tmp → `SELECT * FROM pragma_integrity_check` harus `"ok"` (`INTEGRITY_FAILED:<msg>`).
       - `std::fs::rename(tmp, final)` (`IO:<msg>`).
       - Rotasi via `select_files_to_delete` (error hapus satu file di-log, tidak menggagalkan backup).
     - Unit test Rust (`#[cfg(test)]`): `is_valid_date_stamp` dan `select_files_to_delete` sesuai Step 1.5d.
   - `lib.rs`: pasang `.plugin(tauri_plugin_dialog::init())`, `.plugin(tauri_plugin_fs::init())`, dan register `backup::backup_database`.
   - `capabilities/default.json`: tambahkan `"dialog:default"` dan `"fs:allow-write-text-file"`.
3. **Kontrak integrasi M2 (stub) & indikator (`src/types/integrations.ts`, `src/integrations/*`, `src/lib/syncIndicator.ts`):**
   - Tulis `src/types/integrations.ts`, `CalendarProvider.ts`, `EmailProvider.ts`, dan `syncRegistry.ts` sesuai §5.5 (daftarkan 3 sumber placeholder M1: `"Kalender Outlook (.ics)"`, `"Kalender Google (.ics)"`, `"Email Classic Outlook"` dengan state `'not_configured'`).
   - `src/lib/syncIndicator.ts` + `syncIndicator.test.ts`: implementasikan `syncHubIndicator` + seluruh unit test Step 1.5d (`warning`, `healthy`, `neutral`).
4. **Backup Service, Auto-Backup, Export JSON & Pra-Migrasi:**
   - `src/features/sync/backupService.ts`: `runBackup(reason)` dan `backupErrorMessage(code)`. Baca `backup.dir` & `backup.keep`, invoke `backup_database`, simpan `backup.last_at`, `backup.last_status` (`ok` / `error:<CODE>`), `backup.last_path`, lalu `invalidate.settings()`.
   - `src/features/sync/useAutoBackup.ts` (pasang di `src/app/AppShell.tsx`): tunda 10 detik setelah start lalu interval 30 menit; jika `backup.dir` ada dan (`last_at` kosong atau `toLocalDate(last_at) !== today`) → `runBackup('auto')` tanpa toast.
   - `src/db/repos/exportRepo.ts` + `src/features/sync/exportJson.ts`: `dumpAll()` semua 10 tabel (`format: 'haven-export'`, `schemaVersion`, `exportedAt`, `tables`) dan `exportAllToJson()` via `save()` (`haven_export_${today}.json`) + `writeTextFile`.
   - `src/db/migrate.ts`: bila `currentVersion >= 1` dan ada migrasi pending, panggil `invoke('backup_database', { destDir: `${dataDir}\\pre-migration`, dateStamp: todayLocal(), keep: 3 })` sebelum menjalankan migrasi.
5. **UI Sync Hub & Settings:**
   - `SyncButton.tsx`: indikator `healthy` (`text-sage`), `neutral` (`text-forest-muted`), `warning` (titik 6px `bg-warn` pojok kanan atas); klik membuka `SyncHubPopover`.
   - `SyncHubPopover.tsx` (lebar 340px): seksi **External Sync** (3 sumber M2 + tombol `Sync Semua Sekarang` disabled) dan **Data Safety** (path folder / `"Pilih folder"`, status snapshot terakhir, tombol `Backup Snapshot` primary & `Export JSON` soft).
   - `BackupSection.tsx` + `sections.ts`: tombol `Pilih folder…` (`open({ directory: true })`), tolak jika path sama dengan `dataDir` (`"Pilih folder di luar folder data aktif"`), tampilkan retensi 7 hari, tombol `Backup sekarang`, dan status terakhir.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] `cargo tree -i libsqlite3-sys --manifest-path src-tauri/Cargo.toml` hanya memiliki satu versi.
- [ ] Unit test Rust `backup.rs` (`is_valid_date_stamp`, `select_files_to_delete`) dan TS `syncIndicator.test.ts` seluruhnya lulus.
- [ ] `cargo clippy -- -D warnings` lulus tanpa warning.
- [ ] Kontrak M2 stub terpasang di `src/integrations/` dan restore tetap kontrak tipe saja (implementasi M3).
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `verification_command` berjalan dengan exit code `0`.

### Catatan Verifikasi Manual (Setelah Worker Selesai — Jangan Dijalankan Worker)
- Jalankan `npm run tauri dev`: pilih folder backup di luar `dataDir` → klik `Backup Snapshot` → cek file `haven_backup_YYYY-MM-DD.db` valid (`integrity_check = ok`) dan ikon awan berubah sage; jalankan backup 2x sehari (menimpa tanpa sisa `.tmp.db`); uji rotasi 7 file dengan 8 dummy + `catatan.txt` (file asing utuh); rename folder backup untuk cek toast error + titik peringatan amber; uji `Export JSON`; dan uji auto-backup ±10 detik setelah `backup.last_at` diubah ke kemarin.
