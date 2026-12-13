---
task_id: T15
title: "Step 1.5e — Panel Kanan: Kalibrasi Malam & Modal Selesaikan Hari"
depends_on:
  - T14
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/components/ui/DotRating.tsx"
  - "src/hooks/useDebouncedCallback.ts"
  - "src/db/repos/reviewsRepo.ts"
  - "src/db/repos/tasksRepo.ts"
  - "src/features/review/useReview.ts"
  - "src/features/review/EveningCalibrationCard.tsx"
  - "src/features/review/CloseDayDialog.tsx"
  - "src/features/home/HomePage.tsx"
verification_command: "npm run typecheck && npm run test"
---

## 1. Tujuan Mikro
Menyelesaikan Milestone 1 dengan kartu *Kalibrasi Malam* di dasar kolom kanan (skor Energi/Fokus 1–5 + 1 kemenangan autosave) dan modal `Selesaikan Hari` untuk membersihkan seluruh sisa tugas belum selesai (`Geser ke Besok` / `Kembalikan ke Proyek|Inbox` / `Hapus`), menulis catatan penyesuaian besok, serta memicu snapshot backup.

## 2. Konteks & Referensi (Read-Only)
- `plan_m0_m1.md` (§6 Step 1.5e, §7.2, §7.3) — Kontrak `reviewsRepo.upsertReview`, `tasksRepo` close-day helpers, `DotRating`, `EveningCalibrationCard`, dan alur 2 langkah `CloseDayDialog`.
- `src/db/repos/reviewsRepo.ts`, `src/db/repos/tasksRepo.ts`, `src/features/sync/backupService.ts`, `src/features/home/HomePage.tsx` — File yang dimodifikasi/digunakan.

## 3. Instruksi Implementasi Detail
1. **Utilitas & UI dasar:**
   - `src/hooks/useDebouncedCallback.ts`: hook debounce aman dengan flush/cancel pada unmount.
   - `src/components/ui/DotRating.tsx`: `role="radiogroup"`, 5 titik 14px (target klik memadai, `bg-sage` terisi / `bg-sand` kosong), navigasi keyboard panah kiri/kanan, label (`Energi`/`Fokus`), dan indikator nilai `({v}/5)`.
2. **Lengkapi Repo (`src/db/repos/reviewsRepo.ts` & `tasksRepo.ts`):**
   - `reviewsRepo.ts`:
     - `getReview(date: LocalDate): Promise<DailyReview | null>`
     - `upsertReview(date: LocalDate, patch: Partial<Pick<DailyReview, 'energyScore' | 'focusScore' | 'dailyWin' | 'adjustmentNote' | 'closedAt'>>)`: gunakan whitelist nama kolom untuk hanya memperbarui field yang ada di `patch` dengan `INSERT ... ON CONFLICT(review_date) DO UPDATE SET ..., updated_at = excluded.updated_at, deleted_at = NULL`, semua nilai via bound parameter `$1..$n`.
   - `tasksRepo.ts`:
     - `listUnfinishedForClose(today: LocalDate): Promise<TaskWithProject[]>` (`deleted_at IS NULL AND is_done = 0 AND due_date IS NOT NULL AND due_date <= $1 AND priority IN ('MIT', 'Reguler')`).
     - `deferToTomorrow(id: ID, today: LocalDate)`: set `due_date = addDays(today, 1)` (prioritas tetap).
     - `returnToBacklog(id: ID)`: set `due_date = NULL, priority = CASE WHEN project_id IS NULL THEN 'Inbox' ELSE 'Reguler' END`.
3. **Hooks (`src/features/review/useReview.ts`):**
   - Tambahkan `useTodayReview(today)`, `useUpsertReview(today)` (`invalidate.reviews()`), `useUnfinishedForClose(today)`, serta mutasi `deferToTomorrow`, `returnToBacklog`, dan `softDeleteTask` (`invalidate.tasks()`).
4. **Komponen Kalibrasi & Modal (`src/features/review/`):**
   - `EveningCalibrationCard.tsx`:
     - Header `"KALIBRASI MALAM"`.
     - Dua `DotRating` untuk `Energi` dan `Fokus` (simpan langsung saat klik).
     - Input `"1 kemenangan hari ini…"` (`maxLength={200}`, autosave debounce 600ms + saat `onBlur`, indikator kecil `"Tersimpan"`).
     - Tombol full-width `Selesaikan Hari` (`variant="primary"`). Jika `review?.closedAt` ada → tampilkan `"Hari ditutup pukul HH:mm"` dan ubah tombol menjadi `Tutup Ulang Hari` (`variant="soft"`).
   - `CloseDayDialog.tsx`:
     - **Langkah 1:** daftar `listUnfinishedForClose(today)` dengan counter `"Sisa {n} tugas perlu keputusan"`. Tiap baris memiliki 3 tombol: `Geser ke Besok`, `Kembalikan ke Proyek` (atau `Kembalikan ke Inbox` bila `projectId === null`), dan `Hapus`.
     - **Langkah 2:** textarea `"Catatan penyesuaian untuk besok (1 kalimat)"` (`maxLength={280}`), terisi awal dari `review?.adjustmentNote ?? ''`.
     - Tombol `Tutup Hari` (`variant="primary"`) **disabled sampai `n === 0`**.
     - Saat konfirmasi: `await upsertReview(today, { adjustmentNote, closedAt: nowIso() })` → `const res = await runBackup('close-day')` → toast sesuai outcome (`"Hari ditutup. Snapshot tersimpan."` / `"Hari ditutup. Atur folder backup lewat ikon awan."` / `backupErrorMessage(res.code)`) → `invalidate.all()` → tutup modal.
5. **Integrasi (`src/features/home/HomePage.tsx`):**
   - Pasang `EveningCalibrationCard` di dasar kolom kanan (di bawah `HabitTodayCard`).

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] `reviewsRepo.upsertReview` hanya memperbarui kolom whitelist dalam `patch` memakai bound parameter.
- [ ] `CloseDayDialog` menonaktifkan tombol `Tutup Hari` selama masih ada tugas belum selesai (`n > 0`) dan memicu `runBackup('close-day')` saat konfirmasi.
- [ ] `DotRating` mendukung aksesibilitas keyboard (`role="radiogroup"`, panah kiri/kanan) tanpa emoji.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `verification_command` berjalan dengan exit code `0`.

### Catatan Verifikasi Manual (Setelah Worker Selesai — Jangan Dijalankan Worker)
- Jalankan `npm run tauri dev` dan lakukan uji ritual harian Checkpoint M1 (`plan_m0_m1.md` §7.2 & §7.3):
  - Uji `DotRating` Energi/Fokus, autosave 1 kemenangan, modal `Selesaikan Hari` dengan 2 MIT + 1 overdue (tombol `Tutup Hari` baru aktif setelah semua 3 diputuskan), isi catatan penyesuaian, cek toast + update file backup, dan majukan jam Windows ke esok hari untuk memastikan *Catatan Hari Ini* menampilkan kutipan tersebut tanpa restart.
  - Jalankan Design QA final (`ux-ui-gates` contrast + cek keyboard `Tab`/`Esc` + pastikan nol emoji).
