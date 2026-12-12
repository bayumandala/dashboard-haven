---
task_id: T34
title: "Bangun tab Analytics dengan tren konsistensi 30 hari, korelasi energi/fokus vs MIT, dan laporan mingguan"
depends_on: ["T31", "T33"]
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/db/repos/analyticsRepo.ts"
  - "src/lib/analyticsMath.ts"
  - "src/lib/analyticsMath.test.ts"
  - "src/features/analytics/useAnalytics.ts"
  - "src/features/analytics/AnalyticsPage.tsx"
  - "src/app/tabs.ts"
verification_command: "npm run typecheck && npm run test"
---

## 1. Tujuan Mikro
Mengganti placeholder tab `Analytics` dengan visualisasi SVG ringan (tanpa dependency baru) untuk tren konsistensi habit 30 hari, korelasi skor energi/fokus terhadap penyelesaian MIT, serta ringkasan durasi fokus mingguan.

## 2. Konteks & Referensi (Read-Only)
- `src/db/migrations/001_init.sql` — tabel `tasks`, `focus_sessions`, `habit_logs`, `habits`, `daily_reviews`.
- `src/lib/habitMath.ts` — referensi pola fungsi murni & unit test Vitest.
- `DESIGN.md` — gunakan warna token (`--color-sage-strong`, `--color-warn-strong`, `--color-forest`, `--color-sand`), tanpa animasi loop.

## 3. Instruksi Implementasi Detail
1. Buat `src/lib/analyticsMath.ts` berisi fungsi murni:
   - `buildDailyMitSeries(dates, tasks)`: menghitung jumlah MIT selesai vs total per tanggal.
   - `buildHabitConsistencySeries(dates, habits, logs)`: menghitung % konsistensi harian selama 30 hari.
   - `computeEnergyFocusCorrelation(reviews, mitSeries)`: mengelompokkan rata-rata penyelesaian MIT per level skor energi/fokus (1–5) dan ringkasan agregasi mingguan.
2. Buat unit test `src/lib/analyticsMath.test.ts` (minimal 4 test case termasuk kondisi data kosong).
3. Buat `src/db/repos/analyticsRepo.ts` yang menarik data 30 hari terakhir dari `tasks`, `focus_sessions`, `habits`, `habit_logs`, dan `daily_reviews`.
4. Buat `src/features/analytics/useAnalytics.ts` (TanStack Query) dan `src/features/analytics/AnalyticsPage.tsx` (default & named export):
   - Header `<h1>` ("Analytics") + 4 kartu KPI ringkas 30 hari (Konsistensi Habit, % MIT Selesai, Total Jam Fokus, Rata-rata Energi/Fokus).
   - Grafik garis/area SVG responsif **Tren Konsistensi Habit 30 Hari** (dengan `aria-label` & fallback teks saat data kosong).
   - Grafik batang SVG **Korelasi Energi & Fokus vs Penyelesaian MIT** + ringkasan **Laporan Mingguan (7 Hari Terakhir)**.
5. Di `src/app/tabs.ts`, arahkan `id: "analytics"` ke `() => import("../features/analytics/AnalyticsPage")` dan tandai siap.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] Seluruh grafik merender bersih di desktop & mobile tanpa library chart eksternal tambahan.
- [ ] Kondisi database kosong menampilkan `EmptyState` ramah tanpa error pembagian nol (`NaN`).
- [ ] Unit test `analyticsMath.test.ts` lulus seluruhnya.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `npm run typecheck && npm run test` berjalan dengan exit code `0`.