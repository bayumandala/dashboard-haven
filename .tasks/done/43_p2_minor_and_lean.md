---
task_id: T43
title: "P2 Minor & Lean Cleanup (dead code, reuse helpers, validation, TaskRow)"
depends_on:
  - T42
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/smoke_hello.py"
  - "src/components/layout/PlaceholderTab.tsx"
  - "package.json"
  - "package-lock.json"
  - "src/integrations/calendar/IcsCalendarProvider.ts"
  - "src/features/sync/backupService.ts"
  - "src/features/review/CloseDayDialog.tsx"
  - "src/features/settings/BackupSection.tsx"
  - "src/features/sync/SyncHubPopover.tsx"
  - "src/features/sync/useAutoBackup.ts"
  - "src-tauri/src/backup.rs"
  - "src-tauri/src/timer.rs"
  - "src/styles/index.css"
  - "src/lib/validation.ts"
  - "src/features/tasks/TaskRow.tsx"
verification_command: "npm run typecheck && npm test && cargo test --manifest-path src-tauri/Cargo.toml"
---

## 1. Tujuan Mikro
Membersihkan file/dependency/simbol mati, menyederhanakan `backup.rs` dengan reuse helper yang sudah ada, menghapus `#[allow(dead_code)]` yang tak perlu di `timer.rs`, mengganti komentar draf dan warna hard-coded tersisa di `index.css`, memperkuat validasi `meetingUrl`, serta meningkatkan tinggi menu item dan error handling toast di `TaskRow.tsx`.

## 2. Konteks & Referensi (Read-Only)
- File mati: `src/smoke_hello.py`, `src/components/layout/PlaceholderTab.tsx`.
- Dependency mati: `@fontsource-variable/inter` di `package.json`.
- Fungsi mati: `createIcsCalendarProvider` di `src/integrations/calendar/IcsCalendarProvider.ts`.
- Parameter tak terpakai: `_reason` di `runBackup` (`src/features/sync/backupService.ts`) dan 4 caller (`CloseDayDialog.tsx`, `BackupSection.tsx`, `SyncHubPopover.tsx`, `useAutoBackup.ts`).
- `src-tauri/src/backup.rs` — `backup_database` masih menduplikasi logika `VACUUM INTO` dan `pragma_integrity_check` alih-alih memanggil `vacuum_into_file` dan `check_integrity`.
- `src-tauri/src/timer.rs` — atribut `#[allow(dead_code)]` pada `remaining_ms`, `format_mmss`, `truncate_label`, `tooltip_text`.
- `src/styles/index.css` — komentar draf baris 11 (`/* Turunan & semantik (TAMBAHAN, butuh persetujuan) */`) serta hex/rgba hard-coded di baris 237–253 dan 358 (`#2b332c`, `#646b63`, `#1e252e`, `#3f4740`, `rgba(30, 37, 46, ...)`, `#8A8471`).
- `src/lib/validation.ts` — validasi `meetingUrl` hanya memakai `startsWith`.
- `src/features/tasks/TaskRow.tsx` — menu item `h-8` dan mutasi `promote`/`demote`/`moveToToday`/`deleteTask` belum punya `onError` toast.

## 3. Instruksi Implementasi Detail
1. **Hapus dead files & unused deps**:
   - Hapus `src/smoke_hello.py` dan `src/components/layout/PlaceholderTab.tsx`.
   - Hapus `@fontsource-variable/inter` dari `package.json` (dan sesuaikan `package-lock.json` dengan `npm uninstall @fontsource-variable/inter`).
   - Hapus fungsi `createIcsCalendarProvider` dari `src/integrations/calendar/IcsCalendarProvider.ts`.
   - Hapus parameter `_reason: BackupReason` dari `runBackup` (dan hapus type `BackupReason` bila sudah tidak dipakai) di `src/features/sync/backupService.ts`, lalu perbarui 4 caller (`CloseDayDialog.tsx`, `BackupSection.tsx`, `SyncHubPopover.tsx`, `useAutoBackup.ts`) agar memanggil `runBackup()`.
2. **`src-tauri/src/backup.rs`**:
   - Di `backup_database`, ganti blok inline `VACUUM INTO` dengan `vacuum_into_file(&db_path, &tmp_path).await` dan blok inline `pragma_integrity_check` dengan `check_integrity(&tmp_path).await`, tetap membersihkan `tmp_path` saat gagal.
3. **`src-tauri/src/timer.rs`**:
   - Hapus atribut `#[allow(dead_code)]` pada item yang memang sudah dipakai (`remaining_ms`, `format_mmss`, `truncate_label`, `tooltip_text`).
4. **`src/styles/index.css`**:
   - Hapus/rapikan komentar draf baris 11 (`/* Turunan & semantik (TAMBAHAN, butuh persetujuan) */`).
   - Ganti warna hex/rgba hard-coded di aturan `.cal-today-btn--away`, `.cal-today-btn--here`, hover-nya (sekitar baris 237–253), serta `.inbox-scroll::-webkit-scrollbar-thumb` (baris 358) menggunakan token CSS yang sudah ada (`--color-forest`, `--color-forest-muted`, `--color-control-border`, `color-mix(...)`, atau token baru di `@theme`).
5. **`src/lib/validation.ts`**:
   - Perkuat validasi `meetingUrl` dengan `new URL(meetingUrl)` dan cek `parsed.protocol === "http:" || parsed.protocol === "https:"` di dalam `try/catch`.
6. **`src/features/tasks/TaskRow.tsx`**:
   - Naikkan tinggi semua `button[role="menuitem"]` dari `h-8` menjadi `min-h-11 sm:min-h-8`.
   - Tambahkan `onError` callback dengan `toast.error(...)` (import `toast` dari `sonner`) untuk mutasi `demote`, `promote`, `moveToToday`, `deleteTask`, dan `setDone` bila gagal.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] `src/smoke_hello.py` dan `src/components/layout/PlaceholderTab.tsx` terhapus.
- [ ] `@fontsource-variable/inter` terhapus dari `package.json`.
- [ ] `createIcsCalendarProvider` terhapus dari `IcsCalendarProvider.ts`.
- [ ] Parameter `_reason` terhapus dari `runBackup` dan seluruh caller diperbarui.
- [ ] `backup_database` memakai `vacuum_into_file` dan `check_integrity`.
- [ ] Atribut `#[allow(dead_code)]` tak perlu terhapus di `timer.rs`.
- [ ] Komentar draf baris 11 dan warna hard-coded di baris 237–253 & 358 `index.css` diganti ke token CSS.
- [ ] `validation.ts` memvalidasi `meetingUrl` dengan `new URL()`.
- [ ] Menu item `TaskRow.tsx` memakai `min-h-11 sm:min-h-8` dan mutasi yang gagal menampilkan `toast.error`.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `verification_command` berjalan dengan exit code `0`.
