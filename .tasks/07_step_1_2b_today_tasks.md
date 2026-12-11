---
task_id: T07
title: "Step 1.2b — Panel Tengah Atas: Top 3 MITs, Pendukung Overdue & Inbox"
depends_on:
  - T06
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/lib/taskBuckets.ts"
  - "src/lib/taskBuckets.test.ts"
  - "src/components/ui/RoundCheckbox.tsx"
  - "src/components/ui/Badge.tsx"
  - "src/components/ui/Collapsible.tsx"
  - "src/components/ui/SectionHeader.tsx"
  - "src/db/repos/tasksRepo.ts"
  - "src/features/tasks/useTasks.ts"
  - "src/features/tasks/TodayTasksPanel.tsx"
  - "src/features/tasks/MitList.tsx"
  - "src/features/tasks/SupportingTasks.tsx"
  - "src/features/tasks/InboxTasks.tsx"
  - "src/features/tasks/TaskRow.tsx"
  - "src/features/tasks/TaskDialog.tsx"
  - "src/features/home/HomePage.tsx"
  - "src/stores/uiStore.ts"
verification_command: "npm run typecheck && npm run test"
---

## 1. Tujuan Mikro
Membangun Zona Eksekusi Harian di bawah Quick Capture Bar yang terdiri dari Top 3 MITs (maksimal 3 slot), daftar Tugas Pendukung Hari Ini (collapsible dengan deteksi Overdue), seksi Inbox collapsible untuk triage cepat, dan modal edit tugas (`TaskDialog`).

## 2. Konteks & Referensi (Read-Only)
- `plan_m0_m1.md` (§3.2, §5.1, §6 Step 1.2b) — Query `listTodayRows`, aturan `bucketTodayTasks`, batas 3 MIT, UI `TaskRow`/`MitList`/`SupportingTasks`/`InboxTasks`/`TaskDialog`.
- `src/db/repos/tasksRepo.ts`, `src/features/tasks/useTasks.ts`, `src/components/ui/Dialog.tsx` — Dasar repo tugas dan dialog.

## 3. Instruksi Implementasi Detail
1. **Logika murni + unit test (`src/lib/taskBuckets.ts` + `taskBuckets.test.ts`):**
   - `bucketTodayTasks(rows: TaskWithProject[], today: LocalDate): TodayBuckets`:
     - `mits`: `priority === 'MIT' && dueDate === today`, maksimal 3 item pertama; kelebihan MIT masuk ke `supporting`.
     - `inbox`: `priority === 'Inbox' && dueDate === null && !isDone`.
     - `supporting`: sisanya dengan `isOverdue = !isDone && dueDate !== null && dueDate < today`, diurutkan: overdue dulu → belum selesai → selesai.
   - Uji seluruh skenario Step 1.2b (`today = '2026-12-09'`): 4 MIT hari ini, Reguler overdue, MIT overdue masuk `supporting`, Inbox tanpa tanggal, dan Reguler hari ini yang sudah selesai.
2. **Komponen UI reusable (`src/components/ui/`):**
   - `RoundCheckbox.tsx`: checkbox bundar 22px (target klik ≥ 32×32px) dengan gaya checked `bg-sage-soft border-sage text-forest`.
   - `Badge.tsx`: lencana untuk kategori (`Kerja`/`Pribadi`), importance (`High`/`Med`/`Low`), dan status (`Overdue` `bg-danger-soft text-danger`).
   - `Collapsible.tsx`: wrapper buka/tutup terkontrol (`open`, `onOpenChange`) dengan ikon `ChevronDown`/`ChevronRight`.
   - `SectionHeader.tsx`: header seksi konsisten (`text-xs tracking-wider uppercase text-forest-muted`) + slot kanan.
3. **Lengkapi `src/db/repos/tasksRepo.ts` & `src/features/tasks/useTasks.ts`:**
   - Tambahkan `MitSlotsFullError` dan metode repo: `listTodayRows(today)` (query sesuai Step 1.2b memakai `localDayBoundsUtc(today)`), `setTaskDone(id, done)`, `promoteToMit(id, today)` (cek `COUNT(*) >= 3` → throw `MitSlotsFullError`), `demoteToSupporting(id)`, `moveToToday(id, today)`, `updateTask(id, patch)` (whitelist kolom `title`, `priority`, `importance`, `due_date`, `est_minutes`, `project_id`), dan `softDeleteTask(id)`.
   - Tambahkan query `useTodayTasks(today)` (`qk.tasksToday(today)`) dan hook mutasi di `useTasks.ts` dengan `invalidate.tasks()`. Tangkap `MitSlotsFullError` dan tampilkan toast `"Slot MIT penuh (maks 3). Turunkan salah satu dulu."`.
4. **Store & Komponen Tugas (`src/stores/uiStore.ts`, `src/features/tasks/`):**
   - Tambahkan `supportingOpen: boolean` (default `true`) dan `setSupportingOpen(open: boolean)` di `uiStore`.
   - `TaskRow.tsx`: mendukung `variant: 'mit' | 'supporting' | 'inbox'`. Varian `mit`/`supporting`: `RoundCheckbox`, judul (truncate + `title` full, `line-through text-forest-muted` bila selesai), lencana kategori proyek (jika ada), lencana importance, `{est}m`, lencana `Overdue`, tombol `▶` (`disabled` di step ini dengan tooltip `"Timer di Step 1.3"`), dan menu aksi (`Edit`, `↑ MIT` / `↓ Pendukung`, `Hapus`). Varian `inbox`: ganti checkbox & `▶` dengan tombol `→ Hari Ini` dan `→ MIT` (plus `Hapus`).
   - `MitList.tsx`: header `"ZONA EKSEKUSI HARIAN — Top 3 MITs"` + `n/3`; selalu render 3 slot (slot kosong bergaris putus-putus sand dengan teks `"Slot MIT kosong — angkat dari Pendukung/Inbox"`).
   - `SupportingTasks.tsx`: `Collapsible` terkontrol `uiStore.supportingOpen`, judul `"Tugas Pendukung Hari Ini ({n belum selesai})"`, tombol `+` untuk fokus Quick Capture, dan `id="supporting-tasks"`.
   - `InboxTasks.tsx`: `Collapsible` `"Inbox ({n})"` (default tertutup, tidak dirender bila `n === 0`).
   - `TaskDialog.tsx`: modal edit tugas (Judul*, Prioritas MIT/Reguler/Inbox, Importance High/Med/Low, Estimasi 5–480 step 5, Tanggal). Tampilkan error inline bila memilih MIT saat slot penuh atau judul kosong.
   - `TodayTasksPanel.tsx` & `HomePage.tsx`: gabungkan `MitList`, `SupportingTasks`, `InboxTasks`, dan `TaskDialog` lalu pasang di kolom tengah di bawah `QuickCaptureBar`.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] Seluruh unit test di `src/lib/taskBuckets.test.ts` lulus.
- [ ] Promosi ke MIT menolak tugas ke-4 dengan `MitSlotsFullError` dan toast informatif.
- [ ] Semua SQL di `tasksRepo.ts` memakai bound parameter dan whitelist kolom pada `updateTask`.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `verification_command` berjalan dengan exit code `0`.

### Catatan Verifikasi Manual (Setelah Worker Selesai — Jangan Dijalankan Worker)
- Jalankan `npm run tauri dev`: angkat 3 tugas dari Inbox ke MIT, pastikan tugas ke-4 menampilkan toast "Slot MIT penuh", uji centang/uncentang MIT, ubah `due_date` ke kemarin untuk memverifikasi lencana Overdue di urutan teratas Pendukung, uji collapse/expand, edit/hapus, dan restart app untuk cek persistensi.
