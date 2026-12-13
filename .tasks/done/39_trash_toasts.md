---
task_id: T39
title: "Tambahkan toast sukses dan error pada aksi pulihkan dan hapus permanen TrashDialog di 4 tab"
depends_on: ["T38"]
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/features/tasks/TasksPage.tsx"
  - "src/features/projects/ProjectsPage.tsx"
  - "src/features/habits/HabitsPage.tsx"
  - "src/features/calendar/CalendarPage.tsx"
verification_command: "npm run typecheck && npm run test"
---

## 1. Tujuan Mikro
Menyeragamkan umpan balik notifikasi Sonner (`toast.success` dan `toast.error`) pada seluruh aksi `onRestore` dan `onPermanentDelete` milik `TrashDialog` di tab `Tasks`, `Projects`, `Habits`, dan `Calendar`.

## 2. Konteks & Referensi (Read-Only)
- `src/features/tasks/TasksPage.tsx` — sudah memakai `toast.success` pada `TrashDialog`; tinggal tambahkan `onError`.

## 3. Instruksi Implementasi Detail
1. Di `src/features/tasks/TasksPage.tsx`:
   - Tambahkan `onError: () => toast.error("Gagal memulihkan tugas")` pada `restoreTask.mutate` dan `onError: () => toast.error("Gagal menghapus tugas secara permanen")` pada `permanentDeleteTask.mutate` di `TrashDialog`.
2. Di `src/features/projects/ProjectsPage.tsx`:
   - `toast` sudah terimpor dari `"sonner"`. Tambahkan callback pada `TrashDialog`:
     - `onRestore`: `restoreProject.mutate(id, { onSuccess: () => toast.success("Proyek dipulihkan"), onError: () => toast.error("Gagal memulihkan proyek") })`
     - `onPermanentDelete`: `permanentDeleteProject.mutate(id, { onSuccess: () => toast.success("Proyek dihapus permanen"), onError: () => toast.error("Gagal menghapus proyek secara permanen") })`
3. Di `src/features/habits/HabitsPage.tsx`:
   - Impor `{ toast } from "sonner"`.
   - Tambahkan callback pada `TrashDialog`:
     - `onRestore`: `restoreSkillLog.mutate(id, { onSuccess: () => toast.success("Log keterampilan dipulihkan"), onError: () => toast.error("Gagal memulihkan log keterampilan") })`
     - `onPermanentDelete`: `permanentDeleteSkillLog.mutate(id, { onSuccess: () => toast.success("Log keterampilan dihapus permanen"), onError: () => toast.error("Gagal menghapus log keterampilan secara permanen") })`
4. Di `src/features/calendar/CalendarPage.tsx`:
   - Impor `{ toast } from "sonner"`.
   - Tambahkan callback pada `TrashDialog`:
     - `onRestore`: `restoreLocalEvent.mutate(id, { onSuccess: () => toast.success("Event lokal dipulihkan"), onError: () => toast.error("Gagal memulihkan event lokal") })`
     - `onPermanentDelete`: `permanentDeleteLocalEvent.mutate(id, { onSuccess: () => toast.success("Event lokal dihapus permanen"), onError: () => toast.error("Gagal menghapus event lokal secara permanen") })`

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] Keempat tab (`Tasks`, `Projects`, `Habits`, `Calendar`) menampilkan `toast.success` saat berhasil dan `toast.error` saat gagal pada aksi pulihkan & hapus permanen.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `npm run typecheck && npm run test` berjalan dengan exit code `0`.