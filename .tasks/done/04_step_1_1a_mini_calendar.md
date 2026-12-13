---
task_id: T04
title: "Step 1.1a — Panel Kiri: Mini-Kalender Bulanan & useToday"
depends_on:
  - T03
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "package.json"
  - "package-lock.json"
  - "src/lib/monthGrid.ts"
  - "src/lib/monthGrid.test.ts"
  - "src/lib/hijri.ts"
  - "src/lib/hijri.test.ts"
  - "src/hooks/useToday.ts"
  - "src/db/repos/eventsRepo.ts"
  - "src/features/calendar/useEvents.ts"
  - "src/features/calendar/MiniCalendar.tsx"
  - "src/features/home/HomePage.tsx"
  - "src/stores/uiStore.ts"
verification_command: "npm run typecheck && npm run test"
---

## 1. Tujuan Mikro
Membangun Mini-Kalender bulanan interaktif (dimulai hari Minggu, selalu 42 sel / 6 baris) di kolom kiri Home dengan sub-label kalender Hijriah, titik penanda event dari SQLite, dan hook `useToday` yang otomatis menyegarkan tanggal saat pergantian tengah malam.

## 2. Konteks & Referensi (Read-Only)
- `plan_m0_m1.md` (§3.2, §6 Step 1.1a) — Aturan grid 42 sel mulai Minggu, format Hijriah, perilaku `useToday`, dan styling sel kalender.
- `src/lib/dates.ts`, `src/db/client.ts`, `src/app/queryClient.ts` — Helper tanggal lokal, koneksi DB, dan `qk.eventsMonth`.

## 3. Instruksi Implementasi Detail
1. **Instal paket Step 1.1a:**
   - `npm install date-fns`
2. **Logika murni + unit test (`src/lib/`):**
   - `src/lib/monthGrid.ts` + `src/lib/monthGrid.test.ts`: `buildMonthGrid(year: number, month0: number): { date: LocalDate; inMonth: boolean }[]` selalu mengembalikan tepat 42 sel dimulai hari **Minggu**, plus `WEEKDAY_LABELS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']`. Uji kasus Desember 2026 (`[0]=2026-11-29`, `[2]=2026-12-01 inMonth`, `[41]=2027-01-09`) dan Februari 2026 (`[0]=2026-02-01`).
   - `src/lib/hijri.ts` + `src/lib/hijri.test.ts`: `hijriLabel(ld: LocalDate): string` memakai `Intl.DateTimeFormat('id-ID-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' })`, dengan fallback ke `-u-ca-islamic` bila `resolvedOptions().calendar !== 'islamic-umalqura'`. Uji `hijriLabel('2026-12-09')` cocok `/1448/`.
3. **State & Hook tanggal (`src/stores/uiStore.ts`, `src/hooks/useToday.ts`):**
   - Tambahkan `selectedDate: LocalDate` (default `todayLocal()`) dan `setSelectedDate(d: LocalDate)` pada `uiStore`.
   - `src/hooks/useToday.ts`: state `todayLocal()`, jadwalkan `setTimeout` ke tengah malam lokal berikutnya + 1 detik, serta cek ulang saat `visibilitychange` dan `focus`. Saat hari berganti, panggil `invalidate.all()`, dan perbarui `selectedDate` ke hari baru **hanya jika** `selectedDate` sebelumnya sama dengan hari lama.
4. **Repo & Query (`src/db/repos/eventsRepo.ts`, `src/features/calendar/useEvents.ts`):**
   - `eventsRepo.listEventStartsInRange(fromIso, toIso): Promise<IsoDateTime[]>` memakai query bound parameter `SELECT start_time FROM calendar_events_cache WHERE deleted_at IS NULL AND start_time >= $1 AND start_time < $2`.
   - `useMonthEventDays(ym: string)`: query dengan `qk.eventsMonth(ym)` yang memetakan hasil ke `Set<LocalDate>` via `toLocalDate(new Date(iso))`.
5. **Komponen `MiniCalendar.tsx` & integrasi `HomePage.tsx`:**
   - Header: tombol `<` / `>` (`ChevronLeft`/`ChevronRight`, `aria-label` "Bulan sebelumnya"/"Bulan berikutnya") dan judul bulan-tahun `font-display` (klik judul kembali ke bulan ini & pilih hari ini).
   - Grid 7 kolom (`role="grid"`), sel `button` minimal 32×32px, `aria-pressed` untuk terpilih, `aria-current="date"` untuk hari ini. Gaya: terpilih `bg-sage text-forest font-semibold rounded-[10px]`, hari ini non-terpilih `ring-1 ring-sage`, luar bulan `text-forest-muted/50`. Titik event 4px `bg-sage` (`bg-forest` bila sel terpilih).
   - Navigasi keyboard: panah kiri/kanan/atas/bawah menggeser `selectedDate` ±1/±7 (ganti bulan otomatis), tombol `Home` kembali ke hari ini.
   - Sub-label `hijriLabel(selectedDate)` (`text-xs text-forest-muted`) di bawah grid.
   - Pasang `MiniCalendar` (dan panggil `useToday()`) di kolom kiri `src/features/home/HomePage.tsx`.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] `buildMonthGrid` selalu menghasilkan 42 sel dimulai hari Minggu dan semua test `monthGrid.test.ts` + `hijri.test.ts` lulus.
- [ ] `useToday` menangani pergantian hari via timer tengah malam + `visibilitychange`/`focus` serta memanggil `invalidate.all()`.
- [ ] `MiniCalendar` terpasang di kolom kiri `HomePage` dengan aksesibilitas keyboard dan titik event dari SQLite.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `verification_command` berjalan dengan exit code `0`.

### Catatan Verifikasi Manual (Setelah Worker Selesai — Jangan Dijalankan Worker)
- Jalankan `npm run tauri dev`: verifikasi grid 6 baris tetap (tanpa lompatan layout saat klik `<`/`>`), klik tanggal mengubah sorotan + label Hijriah, sisipkan event uji di SQLite untuk memastikan titik event muncul, dan uji pergantian tengah malam.
