---
task_id: T38
title: "Pasang tombol Recycle Bin (TrashDialog) di bagian paling bawah tab Tasks, Projects, Habits, dan Calendar"
depends_on: ["T37"]
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/features/tasks/useTasks.ts"
  - "src/features/tasks/TasksPage.tsx"
  - "src/features/projects/useProjects.ts"
  - "src/features/projects/ProjectsPage.tsx"
  - "src/features/habits/useHabits.ts"
  - "src/features/habits/HabitsPage.tsx"
  - "src/features/calendar/useEvents.ts"
  - "src/features/calendar/CalendarPage.tsx"
verification_command: "npm run typecheck && npm run test"
---

## 1. Tujuan Mikro
Menghubungkan `TrashDialog` ke bagian paling bawah halaman `Tasks`, `Projects`, `Habits` (untuk `skill_logs`), dan `Calendar` (untuk event lokal) sehingga pengguna bisa melihat dan memulihkan item terhapus dari masing-masing tab.

## 2. Konteks & Referensi (Read-Only)
- `src/components/ui/TrashDialog.tsx` — komponen generik hasil T37.
- `src/app/queryClient.ts` — pastikan query key memakai prefix `"tasks"`, `"projects"`, `"skill-logs"`, `"events"` agar otomatis ter-invalidasi saat mutasi berjalan.

## 3. Instruksi Implementasi Detail
1. **Tasks (`useTasks.ts`, `TasksPage.tsx`):**
   - Tambahkan hook `useDeletedTasks()` (`queryKey: ["tasks", "deleted"]`) dan `usePermanentDeleteTask()` (`invalidate.tasks()`).
   - Di paling bawah `TasksPage.tsx`, render `<div className="flex justify-end pt-2"><TrashDialog label="Sampah Tugas" ... /></div>` yang memanggil `useRestoreTask` dan `usePermanentDeleteTask` + toast Sonner saat berhasil.
2. **Projects (`useProjects.ts`, `ProjectsPage.tsx`):**
   - Tambahkan hook `useDeletedProjects()` (`queryKey: ["projects", "deleted"]`) dan `usePermanentDeleteProject()` (`invalidate.projects()`).
   - Di paling bawah `ProjectsPage.tsx`, render `<TrashDialog label="Sampah Proyek" ... />` terhubung ke `useRestoreProject` dan `usePermanentDeleteProject`.
3. **Habits / Skill Logs (`useHabits.ts`, `HabitsPage.tsx`):**
   - Tambahkan hook `useDeletedSkillLogs()` (`queryKey: ["skill-logs", "deleted"]`), `useRestoreSkillLog()`, dan `usePermanentDeleteSkillLog()` (invalidate `["skill-logs"]`).
   - Di paling bawah `HabitsPage.tsx`, render `<TrashDialog label="Sampah Log Keterampilan" ... />`.
4. **Calendar (`useEvents.ts`, `CalendarPage.tsx`):**
   - Tambahkan hook `useDeletedLocalEvents()` (`queryKey: ["events", "deleted"]`), `useRestoreLocalEvent()`, dan `usePermanentDeleteLocalEvent()` (`invalidate.events()`).
   - Di paling bawah `CalendarPage.tsx`, render `<TrashDialog label="Sampah Event Lokal" ... />`.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] Tombol Recycle Bin muncul di bagian paling bawah tab `Tasks`, `Projects`, `Habits`, dan `Calendar`.
- [ ] Klik `Pulihkan` langsung mengembalikan item ke daftar aktif tanpa perlu reload halaman.
- [ ] Klik `Hapus Permanen` menghapus baris dari daftar sampah dan SQLite secara permanen.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `npm run typecheck && npm run test` berjalan dengan exit code `0`.