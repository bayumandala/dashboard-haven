---
task_id: T32
title: "Bangun tab penuh Calendar dengan tampilan Bulanan dan Mingguan serta manajemen Event"
depends_on: ["T29"]
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/features/calendar/CalendarPage.tsx"
  - "src/app/tabs.ts"
verification_command: "npm run typecheck && npm run test"
---

## 1. Tujuan Mikro
Mengganti placeholder tab `Calendar` dengan tampilan kalender penuh yang memiliki mode `Bulan` dan `Minggu`, menampilkan event dari SQLite dengan gaya batang solid (`confirmed`) / arsir (`tentative`), dan terhubung ke `EventDialog`.

## 2. Konteks & Referensi (Read-Only)
- `src/features/calendar/useEvents.ts` — hook `useEventsInRange` untuk mengambil event dalam rentang tanggal.
- `src/features/calendar/EventDialog.tsx` — dialog tambah/edit/hapus event lokal.
- `src/lib/monthGrid.ts`, `src/lib/eventBar.ts`, `src/lib/hijri.ts`, `src/lib/dates.ts` — helper grid bulanan, styling batang status, dan tanggal Hijriah.

## 3. Instruksi Implementasi Detail
1. Buat `src/features/calendar/CalendarPage.tsx` (default & named export):
   - Header `<h1>` ("Calendar") + navigasi periode (`< | Hari Ini | >`), label bulan/tahun (+ sub-label Hijriah), toggle mode `Bulan | Minggu`, dan tombol `+ Tambah Event`.
   - **Mode Bulan:** Grid 7 kolom (Min–Sab atau Sen–Min konsisten dengan `MiniCalendar`) dengan sel tinggi cukup untuk menampilkan maksimal 3 chip event per tanggal (+ indikator `+N lainnya`). Klik sel kosong membuka tambah event di tanggal tersebut; klik event membuka `EventDialog` mode edit.
   - **Mode Minggu:** Grid 7 kolom hari dengan daftar blok waktu kronologis per hari (memisahkan *All Day* di bagian atas), menampilkan jam mulai–selesai, lokasi, dan indikator `eventBar` (`confirmed` solid vs `tentative` arsir).
   - Gunakan kontras warna terukur sesuai `DESIGN.md` (`sage-strong`, `forest`, `sand`).
2. Di `src/app/tabs.ts`, arahkan `id: "calendar"` ke `() => import("../features/calendar/CalendarPage")` dan tandai siap.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] Mode `Bulan` dan `Minggu` dapat diganti tanpa error, serta navigasi periode berfungsi akurat.
- [ ] Klik event membuka `EventDialog` untuk edit/hapus dan tombol `+ Tambah Event` menyimpan event baru ke SQLite.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `npm run typecheck && npm run test` berjalan dengan exit code `0`.