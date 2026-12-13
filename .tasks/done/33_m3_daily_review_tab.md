---
task_id: T33
title: "Bangun tab penuh Daily Review dengan lini masa arsip dan ringkasan agregasi mingguan"
depends_on: ["T29"]
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/db/repos/reviewsRepo.ts"
  - "src/features/review/useReview.ts"
  - "src/features/review/DailyReviewPage.tsx"
  - "src/app/tabs.ts"
verification_command: "npm run typecheck && npm run test"
---

## 1. Tujuan Mikro
Mengganti placeholder tab `Daily Review` dengan lini masa arsip refleksi harian (`daily_reviews`) serta kartu ringkasan agregasi 7 hari terakhir (rata-rata energi, rata-rata fokus, jumlah hari ditutup, dan catatan penyesuaian).

## 2. Konteks & Referensi (Read-Only)
- `src/db/repos/reviewsRepo.ts` — pola `getReview`, `upsertReview`, `rowToDailyReview`.
- `src/features/review/EveningCalibrationCard.tsx` & `CloseDayDialog.tsx` — komponen kalibrasi & penutup hari yang sudah ada.
- `src/components/ui/DotRating.tsx` — tampilan skor 1–5.

## 3. Instruksi Implementasi Detail
1. Di `src/db/repos/reviewsRepo.ts`, tambahkan `listReviewsInRange(from: LocalDate, to: LocalDate): Promise<DailyReview[]>` yang mengurutkan `review_date DESC` dan mengecualikan `deleted_at IS NOT NULL`.
2. Di `src/features/review/useReview.ts`, tambahkan hook `useReviewsHistory(days: number)` yang mengambil riwayat `days` hari terakhir (7 / 30 / 90 hari) beserta kalkulasi ringkasan (rata-rata `energyScore`, rata-rata `focusScore`, total hari dengan `closedAt != null`).
3. Buat `src/features/review/DailyReviewPage.tsx` (default & named export):
   - Header `<h1>` ("Daily Review") + pemilih rentang (`7 Hari | 30 Hari | 90 Hari`).
   - Kartu **Ringkasan Periode** (3–4 metrik KPI ringkas dengan `tabular-nums`: Rata-rata Energi, Rata-rata Fokus, Hari Terselesaikan, Total Kemenangan Tercatat).
   - Panel **Kalibrasi Hari Ini** di sisi atas/kanan (memanfaatkan `EveningCalibrationCard` agar user bisa langsung mengisi dari tab ini).
   - **Lini Masa Arsip:** daftar kartu kronologis per tanggal menampilkan skor energi & fokus, `dailyWin`, `adjustmentNote`, dan badge status (`Selesai` jika `closedAt` terisi).
4. Di `src/app/tabs.ts`, arahkan `id: "review"` ke `() => import("../features/review/DailyReviewPage")` dan tandai siap.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] Lini masa arsip review tampil urut dari terbaru dan dapat difilter 7/30/90 hari.
- [ ] Rata-rata skor energi & fokus terhitung akurat (tidak NaN saat data kosong).
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `npm run typecheck && npm run test` berjalan dengan exit code `0`.