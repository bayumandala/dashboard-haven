---
task_id: T22
title: "Step 2.1a — Parser iCalendar (.ics) & Upsert Mark-and-Sweep di eventsRepo"
depends_on: []
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/lib/icsParser.ts"
  - "src/lib/icsParser.test.ts"
  - "src/db/repos/eventsRepo.ts"
verification_command: "npm run typecheck && npm run test"
---

## 1. Tujuan Mikro
Membangun parser `.ics` murni (termasuk unfolding baris RFC 5545, normalisasi waktu lokal/UTC/all-day, status kehadiran, ekstraksi tautan rapat, dan ekspansi `RRULE` terbatas rentang) beserta unit test, lalu mengimplementasikan `upsertExternalEvents()` secara mark-and-sweep di `eventsRepo.ts`.

## 2. Konteks & Referensi (Read-Only)
- `tech_spec.md` (§4.A Kalender Terpadu Dual `.ics` Feed, §5.B `calendar_events_cache`).
- `plan_m0_m1.md` (§5.5 Kontrak cache M2 di `eventsRepo`).
- `src/db/migrations/001_init.sql` — Definisi tabel `calendar_events_cache` dan unique index `uq_calendar_external(source, external_uid, start_time)`.
- `src/types/integrations.ts` — Interface `NormalizedCalendarEvent`.
- `src/lib/eventBar.ts` — Pemetaan `source` dan `responseStatus` yang sudah dipakai UI Agenda.

## 3. Instruksi Implementasi Detail
1. **Unifikasi tipe di `src/db/repos/eventsRepo.ts`:**
   - Hapus duplikasi deklarasi `NormalizedCalendarEvent` lokal di `eventsRepo.ts`; impor dan re-export langsung dari `../../types/integrations`.
2. **Buat `src/lib/icsParser.ts`:**
   - Ekspor `parseIcsFeed(raw: string, source: "outlook" | "google", range: { from: IsoDateTime; to: IsoDateTime }): NormalizedCalendarEvent[]`.
   - Tangani RFC 5545 line unfolding (`\r\n ` / `\n ` / `\r\n\t` / `\n\t`) dan unescape teks (`\,`, `\;`, `\\`, `\n`).
   - Parse blok `BEGIN:VEVENT` ... `END:VEVENT`:
     - `UID`, `SUMMARY` (fallback `"(Tanpa judul)"`, pangkas maks 300 karakter agar lolos `CHECK`), `LOCATION`, `DESCRIPTION`, `URL`, `DTSTART`, `DTEND`, `DURATION`, `STATUS`, `ATTENDEE`, `RRULE`, `EXDATE`, `RECURRENCE-ID`.
     - Tanggal: dukung `VALUE=DATE` (`YYYYMMDD`, `isAllDay: true`), UTC (`YYYYMMDDTHHMMSSZ`), floating lokal (`YYYYMMDDTHHMMSS`), dan `TZID=...` (minimal dukungan zona umum termasuk `Asia/Makassar`, `Asia/Jakarta`, `Asia/Singapore`, `UTC`, serta Windows TZID `SE Asia Standard Time`, `Singapore Standard Time`, `W. Australia Standard Time` via `Intl.DateTimeFormat` atau offset standar).
     - Pastikan `endTime >= startTime` (jika `DTEND` kosong, gunakan `DURATION` atau default +1 hari untuk all-day / +30 menit untuk timed event).
     - Pemetaan `responseStatus`:
       - `STATUS:CANCELLED` atau `PARTSTAT=DECLINED` -> `"declined"`.
       - `STATUS:TENTATIVE` atau `PARTSTAT=TENTATIVE` atau `PARTSTAT=NEEDS-ACTION` -> `"tentative"`.
       - Selain itu (`CONFIRMED` / `ACCEPTED` / kosong) -> `"confirmed"`.
     - Ekstraksi `meetingUrl`: cari URL `https://` pertama dari `URL`, `LOCATION`, atau `DESCRIPTION` yang cocok dengan domain rapat umum (`teams.microsoft.com`, `meet.google.com`, `zoom.us`, `webex.com`).
     - Ekspansi `RRULE` dalam `range`: dukung `FREQ=DAILY|WEEKLY|MONTHLY|YEARLY`, `INTERVAL`, `COUNT`, `UNTIL`, `BYDAY` (mis. `MO,WE,FR`), hormati `EXDATE` dan override `RECURRENCE-ID`, serta batasi pengaman loop (maks 500 iterasi per VEVENT) agar tidak pernah infinite loop.
     - Filter hanya kemunculan yang beririsan dengan `range` (`endTime > range.from && startTime < range.to`).
3. **Implementasikan `upsertExternalEvents()` di `src/db/repos/eventsRepo.ts`:**
   - Ganti `throw new Error("M2")` dengan implementasi nyata menggunakan transaksi atau langkah atomik:
     - Ambil semua baris aktif (`deleted_at IS NULL`) untuk `source` yang beririsan dengan `range`.
     - Untuk setiap event hasil parser, lakukan `INSERT INTO calendar_events_cache (...) VALUES (...) ON CONFLICT(source, external_uid, start_time) WHERE external_uid IS NOT NULL DO UPDATE SET title = excluded.title, location = excluded.location, meeting_url = excluded.meeting_url, end_time = excluded.end_time, is_all_day = excluded.is_all_day, response_status = excluded.response_status, last_synced = excluded.last_synced, updated_at = excluded.updated_at, deleted_at = NULL`.
     - Lakukan *mark-and-sweep*: baris aktif sebelumnya milik `source` di dalam `range` yang kunci `(external_uid, start_time)`-nya tidak ada pada batch baru di-soft-delete (`deleted_at = now, updated_at = now`). Jangan pernah menyentuh `source = 'local'` atau sumber lain.
     - Kembalikan hitungan `{ inserted, updated, removed }`.
4. **Buat unit test `src/lib/icsParser.test.ts`:**
   - Uji: line unfolding & unescape, all-day event, UTC vs TZID event, mapping `confirmed`/`tentative`/`declined`, ekstraksi link Teams/Meet/Zoom dari `DESCRIPTION`, ekspansi `RRULE` (`DAILY`, `WEEKLY;BYDAY=...`, `COUNT`, `UNTIL`, `EXDATE`), dan keamanan terhadap feed kosong/rusak.
5. **Perbaikan All-Day (`VALUE=DATE`):** Di `src/lib/icsParser.ts`, ubah konversi `kind: "date"` pada `parseDateValue()` dan `wallToMs()` dari `Date.UTC(...)` menjadi tengah malam lokal (`new Date(w.y, w.mo - 1, w.d, 0, 0, 0).getTime()`) agar selaras dengan `localEventTimes` di `eventsRepo.ts` dan tidak bocor ke hari berikutnya di zona waktu non-UTC, lalu sesuaikan ekspektasi test all-day di `src/lib/icsParser.test.ts`.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] `parseIcsFeed` mem-parsing event tunggal, all-day, status tentative/declined, meeting URL, dan `RRULE` tanpa error.
- [ ] `upsertExternalEvents` melakukan upsert memakai `uq_calendar_external` dan soft-delete event stale khusus `source` terkait di dalam `range`.
- [ ] Seluruh unit test di `src/lib/icsParser.test.ts` lulus.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `npm run typecheck && npm run test` berjalan dengan exit code `0`.