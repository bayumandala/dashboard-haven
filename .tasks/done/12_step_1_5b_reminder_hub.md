---
task_id: T12
title: "Step 1.5b — Panel Kanan: Reminder Hub & Badge Lonceng"
depends_on:
  - T11
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/db/repos/remindersRepo.ts"
  - "src/features/reminders/ReminderHub.tsx"
  - "src/features/reminders/useReminders.ts"
  - "src/components/layout/NotificationBell.tsx"
  - "src/stores/uiStore.ts"
  - "src/features/tasks/SupportingTasks.tsx"
  - "src/features/home/HomePage.tsx"
verification_command: "npm run typecheck && npm run test"
---

## 1. Tujuan Mikro
Menghadirkan *Reminder Hub* di kolom kanan dengan 4 hitungan live (Overdue, Deadline rolling 7 hari `today..today+6`, Email Aksi, dan Proyek Berisiko) yang tersinkron langsung dengan badge & popover pada `NotificationBell` di Top Bar.

## 2. Konteks & Referensi (Read-Only)
- `plan_m0_m1.md` (Open Question #3, §5.1, §5.4, §6 Step 1.5b) — Definisi rolling 7 hari (`today` s/d `addDays(today, 6)`), query 4 hitungan dalam 1 SQL, dan perilaku klik baris Overdue.
- `src/components/layout/NotificationBell.tsx`, `src/components/ui/Popover.tsx`, `src/features/tasks/SupportingTasks.tsx` — Komponen yang diperbarui.

## 3. Instruksi Implementasi Detail
1. **Repo (`src/db/repos/remindersRepo.ts`):**
   - Implementasikan `getReminderCounts(today: LocalDate): Promise<ReminderCounts>` dalam 1 query SQL dengan `$1 = today` dan `$2 = addDays(today, 6)` (rolling 7 hari sesuai keputusan Open Question #3):
     - `overdue`: `tasks` aktif belum selesai dengan `due_date < $1`
     - `due_this_week`: `tasks` aktif belum selesai dengan `due_date BETWEEN $1 AND $2`
     - `action_emails`: `email_digests` aktif dengan `category = 'Action' AND triage_status = 'pending'`
     - `risky_projects`: `projects` aktif dengan `lifecycle_status = 'Aktif' AND health_status IN ('Berisiko', 'Terhambat')`
   - Map ke camelCase `ReminderCounts`.
2. **Hook (`src/features/reminders/useReminders.ts`):**
   - `useReminders(today: LocalDate)` dengan query key `qk.reminders(today)`.
3. **Store & Scroll target (`src/stores/uiStore.ts`, `src/features/tasks/SupportingTasks.tsx`):**
   - Pastikan `uiStore` memiliki `supportingOpen` & `setSupportingOpen(open: boolean)` dan `SupportingTasks` memakainya dengan `id="supporting-tasks"`.
4. **Komponen `ReminderHub.tsx` & `NotificationBell.tsx`:**
   - `ReminderHub.tsx`: kartu dengan header `"REMINDER HUB"` dan 4 baris:
     1. Overdue (`AlertCircle`, angka `text-danger` bila > 0; klik → `setTab('home')`, `setSupportingOpen(true)`, lalu scroll halus ke `#supporting-tasks`).
     2. Deadline 7 hari (`CalendarClock`).
     3. Email Aksi (`Mail`, bila 0 tampilkan hint muted `"aktif di M2"`).
     4. Proyek Berisiko (`FolderKanban`, angka `text-warn` bila > 0).
     Semua angka memakai `tabular-nums font-semibold`.
   - `NotificationBell.tsx`: baca `useReminders(today)`. Badge = `overdue + actionEmails` (disembunyikan bila `0`, tampilkan `"9+"` bila `> 9`). Klik membuka `Popover` ringkas berisi 4 baris hitungan yang sama (baris Overdue juga dapat diklik untuk membuka & menggulir ke Tugas Pendukung).
5. **Integrasi (`src/features/home/HomePage.tsx`):**
   - Pasang `ReminderHub` di kolom kanan di bawah `TodayNoteCard`.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] `remindersRepo.getReminderCounts` menghitung 4 metrik dalam 1 query dengan rolling 7 hari (`today` s/d `today + 6`).
- [ ] `ReminderHub` dan `NotificationBell` memakai sumber query `qk.reminders(today)` yang sama sehingga selalu sinkron saat tugas/proyek berubah.
- [ ] Klik baris Overdue membuka `SupportingTasks` dan menggulir ke `#supporting-tasks`.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `verification_command` berjalan dengan exit code `0`.

### Catatan Verifikasi Manual (Setelah Worker Selesai — Jangan Dijalankan Worker)
- Jalankan `npm run tauri dev`: buat tugas dengan due date kemarin → cek Overdue = 1 (terakota) dan badge lonceng = `1` tanpa reload; centang selesai → kembali `0` dan badge hilang; uji tugas due +3 hari, proyek `Terhambat`, popover lonceng, dan klik baris Overdue saat Pendukung tertutup.
