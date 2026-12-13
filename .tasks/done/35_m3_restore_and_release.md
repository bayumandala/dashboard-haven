---
task_id: T35
title: "Implementasikan 1-Click Restore SQLite dengan PRAGMA integrity_check di Rust dan UI BackupSection"
depends_on: ["T34"]
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src-tauri/src/backup.rs"
  - "src-tauri/src/lib.rs"
  - "src/features/sync/backupService.ts"
  - "src/features/settings/BackupSection.tsx"
verification_command: "npm run typecheck && npm run test && cargo test --manifest-path src-tauri/Cargo.toml"
---

## 1. Tujuan Mikro
Menambahkan kapabilitas **1-Click Restore** file backup `.db` yang memvalidasi keutuhan file via `PRAGMA integrity_check` sebelum menimpa database aktif secara aman, serta mengekspos tombolnya di menu Settings -> Backup.

## 2. Konteks & Referensi (Read-Only)
- `src-tauri/src/backup.rs` — implementasi `backup_database` dan helper path backup saat ini.
- `src-tauri/src/paths.rs` — cara resolve `db_path`.
- `src/features/settings/BackupSection.tsx` & `src/features/sync/backupService.ts` — integrasi dialog file Tauri (`@tauri-apps/plugin-dialog`).

## 3. Instruksi Implementasi Detail
1. Di `src-tauri/src/backup.rs`, tambahkan command `#[tauri::command] pub async fn restore_database(app: AppHandle, source_path: String) -> Result<String, String>`:
   - Verifikasi file `source_path` ada dan berekstensi `.db`.
   - Buka koneksi read-only `sqlx::SqlitePool` ke `source_path` dan jalankan `PRAGMA integrity_check;`. Jika hasilnya bukan `"ok"`, batalkan proses dan kembalikan pesan error yang jelas.
   - Sebelum menimpa DB aktif, buat safety backup sementara (`haven_pre_restore_<timestamp>.db`) dari DB aktif via `VACUUM INTO`.
   - Salin `source_path` ke file sementara di direktori DB aktif lalu lakukan penggantian aman ke `haven.db` (hapus file `-wal`/`-shm` lama jika ada).
   - Tambahkan unit test Rust untuk validasi ekstensi & integritas file korup.
2. Daftarkan `backup::restore_database` pada `tauri::generate_handler![...]` di `src-tauri/src/lib.rs`.
3. Di `src/features/sync/backupService.ts`, tambahkan wrapper `restoreDatabase(sourcePath: string): Promise<string>`.
4. Di `src/features/settings/BackupSection.tsx`, tambahkan tombol `Pulihkan dari Backup (.db)` yang membuka file picker (`open` dari `@tauri-apps/plugin-dialog` filter `["db"]`), meminta konfirmasi pengguna, memanggil `restoreDatabase`, lalu memberi notifikasi Sonner agar aplikasi di-reload (`window.location.reload()`).

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] File `.db` yang rusak/bukan SQLite ditolak oleh `PRAGMA integrity_check` tanpa menyentuh DB aktif.
- [ ] File `.db` valid berhasil dipulihkan dan safety backup pra-restore tersimpan.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `npm run typecheck && npm run test && cargo test --manifest-path src-tauri/Cargo.toml` berjalan dengan exit code `0`.