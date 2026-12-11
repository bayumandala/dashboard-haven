---
task_id: T11
title: "Step 1.5a — Panel Kanan: Kartu Catatan Hari Ini"
depends_on:
  - T10
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/db/repos/reviewsRepo.ts"
  - "src/features/notes/TodayNoteCard.tsx"
  - "src/features/review/useReview.ts"
  - "src/features/home/HomePage.tsx"
verification_command: "npm run typecheck && npm run test"
---

## 1. Tujuan Mikro
Menambahkan kartu *Catatan Hari Ini* berlatar `bg-sand` di puncak kolom kanan yang secara otomatis menarik `adjustment_note` non-kosong terbaru dari review sebelum hari ini (`daily_reviews`).

## 2. Konteks & Referensi (Read-Only)
- `plan_m0_m1.md` (§3.2, §5.1, §6 Step 1.5a) — Query `getPreviousReview`, format label sumber, dan empty state.
- `src/lib/dates.ts`, `src/app/queryClient.ts`, `src/features/home/HomePage.tsx` — Helper tanggal lokal, `qk.reviewPrevious`, dan layout kolom kanan.

## 3. Instruksi Implementasi Detail
1. **Repo (`src/db/repos/reviewsRepo.ts`):**
   - Buat mapper `rowToDailyReview(row)` (snake_case → camelCase sesuai `DailyReview` di `src/types/domain.ts`).
   - Implementasikan `getPreviousReview(today: LocalDate): Promise<DailyReview | null>` dengan query bound parameter:
     ```sql
     SELECT * FROM daily_reviews
     WHERE deleted_at IS NULL
       AND review_date < $1
       AND adjustment_note IS NOT NULL
       AND trim(adjustment_note) <> ''
     ORDER BY review_date DESC
     LIMIT 1
     ```
2. **Hook (`src/features/review/useReview.ts`):**
   - Buat `usePreviousReview(today: LocalDate)` dengan query key `qk.reviewPrevious(today)`.
3. **Komponen (`src/features/notes/TodayNoteCard.tsx`):**
   - Kartu berlatar `bg-sand border border-sand-strong/40 rounded-[var(--radius-card)] p-4`.
   - Label atas: `"CATATAN HARI INI"` (`text-xs tracking-wider uppercase text-forest-muted`).
   - Bila ada catatan: tampilkan kutipan (`text-md font-display text-forest`) + baris sumber (`text-xs text-forest-muted`): `"dari review semalam"` jika `reviewDate === addDays(today, -1)`, selain itu `"dari review {hari, D MMM}"` (lokal `id-ID`).
   - Bila kosong: `"Belum ada catatan. Tulis penyesuaian saat Kalibrasi Malam."`.
4. **Integrasi (`src/features/home/HomePage.tsx`):**
   - Pasang `TodayNoteCard` di puncak kolom kanan.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] `reviewsRepo.getPreviousReview` mengambil `adjustment_note` non-kosong terbaru sebelum `today` memakai bound parameter.
- [ ] `TodayNoteCard` menampilkan label `"dari review semalam"` untuk `today - 1`, tanggal pendek untuk review lebih lama, dan empty state saat belum ada data.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `verification_command` berjalan dengan exit code `0`.

### Catatan Verifikasi Manual (Setelah Worker Selesai — Jangan Dijalankan Worker)
- Jalankan `npm run tauri dev`: pastikan empty state tampil pada DB kosong, lalu `INSERT` baris uji `daily_reviews` bertanggal kemarin dengan `adjustment_note` untuk memverifikasi teks + `"dari review semalam"`, lalu ubah tanggal ke 3 hari lalu untuk cek perubahan label tanggal.
