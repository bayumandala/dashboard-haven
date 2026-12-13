---
task_id: T40
title: "P0 Critical Fixes (CSP, backup/restore safety, remove dummy habits)"
depends_on: []
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src-tauri/tauri.conf.json"
  - "src-tauri/src/backup.rs"
  - "src/db/client.ts"
verification_command: "npm run typecheck && cargo test --manifest-path src-tauri/Cargo.toml backup"
---

## 1. Tujuan Mikro
Menerapkan 4 perbaikan kritis kategori P0: memperketat CSP di `tauri.conf.json`, mengamankan overwrite `backup_database` di Windows dan rollback `restore_database` di `backup.rs`, serta menghapus seeding dummy habit di `src/db/client.ts`.

## 2. Konteks & Referensi (Read-Only)
- `src-tauri/tauri.conf.json` — baris 26 saat ini `"csp": null`.
- `src-tauri/src/backup.rs` — `backup_database` (rename ke `final_path` yang mungkin sudah ada di Windows) dan `restore_database` (validasi source sama dengan db aktif, rollback dari `safety_path` jika rename gagal).
- `src/db/client.ts` — `DUMMY_HABITS`, `seedDummyHabits`, panggilan di `initDb()`, serta import `RoutineTime` dan `newId`.

## 3. Instruksi Implementasi Detail
1. **`src-tauri/tauri.conf.json`**:
   - Ubah `"csp": null` menjadi `"csp": "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self' https:;"`.
2. **`src-tauri/src/backup.rs`**:
   - Di `backup_database`:
     - Buat fungsi helper kecil `replace_file_safe(tmp_path: &Path, final_path: &Path) -> Result<(), String>` (atau logika langsung) agar aman menimpa `final_path` yang sudah ada di Windows:
       - Jika `final_path.exists()`, pindahkan sementara `final_path` ke file cadangan (`final_path` dengan ekstensi `.prev.tmp` atau sejenis di folder yang sama; hapus `.prev.tmp` jika sudah ada).
       - Rename `tmp_path` ke `final_path`.
       - Jika rename gagal, kembalikan file `.prev.tmp` ke `final_path` (bila ada), hapus `tmp_path`, lalu return `Err(format!("IO:{e}"))`.
       - Jika rename berhasil, hapus file `.prev.tmp` (abaikan error jika tidak ada).
     - Pastikan `tmp_path` juga dibersihkan jika error terjadi sebelum atau saat rename.
   - Di `restore_database`:
     - Setelah `db_path` diketahui dan bila `db_path.exists()`, cek kesamaan path kanonik: `if let (Ok(src_c), Ok(db_c)) = (std::fs::canonicalize(&source), std::fs::canonicalize(&db_path)) { if src_c == db_c { return Err("RESTORE_SAME_DB".to_string()); } }`. (Ekstrak helper `is_same_file(a: &Path, b: &Path) -> bool` agar mudah di-unit-test.)
     - Simpan `let mut safety_path: Option<PathBuf> = None;` saat membuat `safety_path` di `if db_path.exists()`.
     - Jika `std::fs::rename(&tmp_path, &db_path)` gagal setelah `std::fs::remove_file(&db_path)`: hapus `tmp_path`, dan bila `let Some(ref safety) = safety_path`, coba rollback dengan `std::fs::copy(safety, &db_path)` (abaikan error atau sertakan konteks error di pesan `Err`).
   - Tambahkan unit test kecil di `mod tests` pada `backup.rs` untuk:
     - `is_same_file` (file yang sama -> true, file berbeda -> false).
     - `replace_file_safe` (menimpa file tujuan yang sudah ada di Windows/OS aktif dengan konten baru).
3. **`src/db/client.ts`**:
   - Hapus `DUMMY_HABITS`, `seedDummyHabits`, dan panggilan `await seedDummyHabits(db);` di `initDb()`.
   - Hapus import yang menjadi tidak terpakai (`RoutineTime` dari `../types/domain` dan `newId` dari `./id`).

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] `src-tauri/tauri.conf.json` memiliki CSP sesuai spesifikasi, bukan `null`.
- [ ] `backup_database` aman menimpa `final_path` yang sudah ada dan membersihkan `tmp_path` saat gagal.
- [ ] `restore_database` menolak jika canonical `source == db_path` dan melakukan rollback dari `safety_path` jika `rename(&tmp_path, &db_path)` gagal.
- [ ] `DUMMY_HABITS`, `seedDummyHabits`, dan panggilannya (beserta import tak terpakai) sudah dihapus dari `src/db/client.ts`.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `verification_command` berjalan dengan exit code `0`.
