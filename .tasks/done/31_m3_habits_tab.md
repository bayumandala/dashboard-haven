---
task_id: T31
title: "Bangun tab penuh Habits dengan matriks 7 hari dan Log Eksplorasi Keterampilan (skill_logs)"
depends_on: ["T29"]
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/types/domain.ts"
  - "src/db/repos/skillLogsRepo.ts"
  - "src/features/habits/useHabits.ts"
  - "src/features/habits/SkillLogsPanel.tsx"
  - "src/features/habits/HabitsPage.tsx"
  - "src/app/tabs.ts"
verification_command: "npm run typecheck && npm run test"
---

## 1. Tujuan Mikro
Mengganti placeholder tab `Habits` dengan matriks pelacak kebiasaan 7 hari (Senin–Minggu) yang interaktif beserta modul CRUD **Log Eksplorasi Keterampilan** yang tersimpan ke tabel `skill_logs`.

## 2. Konteks & Referensi (Read-Only)
- `src/db/migrations/001_init.sql` — definisi tabel `skill_logs` (`id, topic, source_material, duration_minutes, key_takeaway, log_date, created_at, updated_at, deleted_at`).
- `src/db/repos/habitsRepo.ts` & `src/lib/habitMath.ts` — gunakan `listAllHabits`, `listLogsInRange`, `toggleHabit`, dan kalkulasi konsistensi 30 hari.
- `src/features/habits/HabitManagerDialog.tsx` — dialog kelola habit yang sudah ada.

## 3. Instruksi Implementasi Detail
1. Di `src/types/domain.ts`, tambahkan interface `SkillLog` sesuai kolom tabel `skill_logs`.
2. Buat `src/db/repos/skillLogsRepo.ts` berisi `listSkillLogs(limit?: number)`, `createSkillLog(input)`, dan `softDeleteSkillLog(id)`.
3. Di `src/features/habits/useHabits.ts`, tambahkan hook `useHabitMatrix(weekStart: LocalDate, weekEnd: LocalDate)` (mengambil habit aktif + `listLogsInRange`) dan hook query/mutasi untuk `skillLogsRepo`.
4. Buat `src/features/habits/SkillLogsPanel.tsx` untuk form tambah log (`topic`, `sourceMaterial`, `durationMinutes`, `keyTakeaway`, `logDate`) dan daftar arsip catatan belajar dengan tombol hapus.
5. Buat `src/features/habits/HabitsPage.tsx` (default & named export):
   - Header `<h1>` ("Habits") + tombol `Kelola Habit` (membuka `HabitManagerDialog`) + navigasi minggu (`< Minggu Lalu | Minggu Ini | Minggu Depan >`).
   - Matriks 7 hari (Sen–Min) dikelompokkan/diurutkan per `routineTime` (`Pagi`, `Siang`, `Malam`), tiap sel bisa diklik untuk toggle selesai (`toggleHabit`), disertai kolom capaian `X/target` mingguan dan bilah progres `#4e6f4c`.
   - Di bawah/samping matriks, render `<SkillLogsPanel />`.
6. Di `src/app/tabs.ts`, arahkan `id: "habits"` ke `() => import("../features/habits/HabitsPage")` dan tandai siap.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] Matriks 7 hari (Senin–Minggu) menampilkan status per hari, bisa di-toggle langsung, dan navigasi antar minggu bekerja.
- [ ] Form & arsip `skill_logs` dapat menambah dan menghapus data secara persisten di SQLite.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `npm run typecheck && npm run test` berjalan dengan exit code `0`.