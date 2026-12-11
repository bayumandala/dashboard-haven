---
task_id: T13
title: "Step 1.5c — Panel Kanan: Habit Hari Ini & Konsistensi 30 Hari"
depends_on:
  - T12
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/lib/habitMath.ts"
  - "src/lib/habitMath.test.ts"
  - "src/db/repos/habitsRepo.ts"
  - "src/features/habits/useHabits.ts"
  - "src/features/habits/HabitTodayCard.tsx"
  - "src/features/habits/HabitRow.tsx"
  - "src/features/habits/HabitManagerDialog.tsx"
  - "src/features/home/HomePage.tsx"
verification_command: "npm run typecheck && npm run test"
---

## 1. Tujuan Mikro
Membangun kartu *Habit Hari Ini* di kolom kanan yang mengelompokkan habit berdasarkan waktu rutinitas (`Pagi`/`Siang`/`Malam` dengan blok saat ini paling atas), mendukung input metrik kuantitatif inline, menampilkan lencana skor konsistensi 30 hari, serta menyediakan `HabitManagerDialog` untuk kelola/arsip habit.

## 2. Konteks & Referensi (Read-Only)
- `plan_m0_m1.md` (§3.2, §5.1, §6 Step 1.5c) — Rumus `consistency30`, `routineBlock`, `sortByRoutine`, kontrak `habitsRepo`, dan UI `HabitTodayCard`/`HabitRow`/`HabitManagerDialog`.
- `src/components/ui/RoundCheckbox.tsx`, `src/components/ui/Badge.tsx`, `src/components/ui/Dialog.tsx`, `src/lib/dates.ts` — Komponen & utilitas yang dipakai ulang.

## 3. Instruksi Implementasi Detail
1. **Logika murni + unit test (`src/lib/habitMath.ts` + `habitMath.test.ts`):**
   - `routineBlock(now: Date): RoutineTime`: jam `< 11` → `'Pagi'`, `< 17` → `'Siang'`, selain itu `'Malam'`.
   - `sortByRoutine(items, current)`: blok aktif dulu, lalu urutan siklik (`Pagi → Siang → Malam → Pagi`), dan di dalam blok urut `sortOrder`.
   - `consistency30(habits, logs, today): number | null`: jendela 30 hari terakhir inklusif `today`. Per habit: `days = min(30, selisih hari sejak createdAt lokal + 1)` (minimal 1), `expected = targetPerWeek * days / 7`, `done = jumlah log completed di jendela`, `skor = min(done, expected)`. Hasil `Math.round(100 * sumSkor / sumExpected)` atau `null` bila `sumExpected === 0`.
   - Tulis seluruh unit test sesuai Step 1.5c (`today = '2026-12-09'`).
2. **Repo (`src/db/repos/habitsRepo.ts`):**
   - `listHabitsToday(today): Promise<HabitToday[]>` (`habits` aktif `is_active = 1` LEFT JOIN `habit_logs` pada `log_date = $1 AND deleted_at IS NULL`).
   - `listLogsInRange(from: LocalDate, to: LocalDate)`.
   - `toggleHabit(habitId, date, completed)` dan `setHabitMetric(habitId, date, value: number | null)` memakai upsert `ON CONFLICT(habit_id, log_date) DO UPDATE ... deleted_at = NULL`; jika `value !== null && value > 0` otomatis set `completed = 1`.
   - `listAllHabits()`, `createHabit(i)`, `updateHabit(id, patch)` (whitelist kolom), `archiveHabit(id)` (`is_active = 0`), `restoreHabit(id)` (`is_active = 1`).
3. **Hooks & Komponen (`src/features/habits/`):**
   - `useHabits.ts`: `useHabitsToday(today)`, `useHabitConsistency(today)`, `useAllHabits()`, dan mutasi yang memanggil `invalidate.habits()`.
   - `HabitRow.tsx`: `RoundCheckbox` (`bg-sage-soft` saat checked) + nama habit + chip metrik (mis. `(5 km)` dari target atau nilai log bila sudah diisi; klik chip membuka input angka inline `step="0.1"`, `Enter` simpan, `Esc` batal).
   - `HabitTodayCard.tsx`: header `"HABIT HARI INI"` + `Badge` konsistensi (`86%` atau `—`, tooltip `"Konsistensi 30 hari vs target mingguan"`) + `IconButton Settings2` (`aria-label="Kelola habit"`). Kelompokkan dengan sub-header `Pagi`/`Siang`/`Malam` (blok aktif paling atas dengan tag `"sekarang"`). Empty state: `"Belum ada habit"` + tombol `"Tambah habit"`.
   - `HabitManagerDialog.tsx`: daftar habit aktif (edit inline nama*, target/minggu 1–7, waktu rutinitas, target metrik, satuan + tombol `Arsipkan`), form `+ Tambah habit`, dan seksi `"Diarsipkan"` dengan tombol aktifkan kembali.
4. **Integrasi (`src/features/home/HomePage.tsx`):**
   - Pasang `HabitTodayCard` di kolom kanan di bawah `ReminderHub`.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] Seluruh unit test di `src/lib/habitMath.test.ts` lulus (termasuk `consistency30`, `routineBlock`, dan `sortByRoutine`).
- [ ] `habitsRepo` menggunakan bound parameter dan upsert `ON CONFLICT(habit_id, log_date)`.
- [ ] Mengisi metrik `> 0` otomatis menandai habit `completed = 1` dan memperbarui skor konsistensi.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `verification_command` berjalan dengan exit code `0`.

### Catatan Verifikasi Manual (Setelah Worker Selesai — Jangan Dijalankan Worker)
- Jalankan `npm run tauri dev`: buka Kelola Habit → tambah 3 habit (`Pagi`, `Siang`, `Malam`) → verifikasi blok waktu sekarang berada paling atas, uji centang & input metrik inline (`Enter` menyimpan dan otomatis centang), cek perubahan persentase konsistensi 30 hari, serta uji Arsipkan & aktifkan kembali.
