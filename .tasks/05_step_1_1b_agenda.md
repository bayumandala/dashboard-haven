---
task_id: T05
title: "Step 1.1b — Panel Kiri: Agenda Vertikal Lokal & Modal Event"
depends_on:
  - T04
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/lib/eventBar.ts"
  - "src/lib/eventBar.test.ts"
  - "src/lib/validation.ts"
  - "src/lib/validation.test.ts"
  - "src/components/ui/TextField.tsx"
  - "src/db/repos/eventsRepo.ts"
  - "src/features/calendar/useEvents.ts"
  - "src/features/calendar/AgendaList.tsx"
  - "src/features/calendar/AgendaItem.tsx"
  - "src/features/calendar/EventDialog.tsx"
  - "src/features/home/HomePage.tsx"
verification_command: "npm run typecheck && npm run test"
---

## 1. Tujuan Mikro
Menampilkan daftar agenda vertikal untuk tanggal terpilih hingga 7 hari ke depan dari SQLite dengan batang status per sumber/respons, serta menyediakan modal CRUD (`+ Tambah Event`, edit, hapus) untuk event lokal dan kontrak stub M2 `upsertExternalEvents`.

## 2. Konteks & Referensi (Read-Only)
- `plan_m0_m1.md` (§3.2, §5.5, §6 Step 1.1b) — Aturan `eventBarKind`, validasi input event, query range, perilaku `AgendaList`/`EventDialog`, dan kontrak stub M2.
- `src/db/repos/eventsRepo.ts`, `src/features/calendar/useEvents.ts`, `src/components/ui/Dialog.tsx`, `src/components/ui/EmptyState.tsx` — File dari step sebelumnya.

## 3. Instruksi Implementasi Detail
1. **Logika murni + unit test (`src/lib/`):**
   - `src/lib/eventBar.ts` + `src/lib/eventBar.test.ts`: `eventBarKind(source, status)` mengembalikan `'local' | 'work-confirmed' | 'work-tentative' | 'personal' | 'declined'` (`declined` diprioritaskan untuk semua source; `outlook` + `tentative` → `work-tentative`), plus `EVENT_BAR_CLASS` sesuai §3.2.
   - `src/lib/validation.ts` + `src/lib/validation.test.ts`: `validateEventInput(i)` memeriksa judul trim 1–300 karakter, `endTime > startTime` bila bukan `isAllDay`, serta `meetingUrl` kosong atau diawali `http://`/`https://`. Sertakan seluruh test kasus tepi Step 1.1b (judul kosong/spasi, `end <= start`, URL tanpa skema, judul dengan apostrof/kutip).
2. **UI Input reusable:**
   - `src/components/ui/TextField.tsx`: field input/label/error inline konsisten dengan token `sand`/`forest`/`danger`.
3. **Lengkapi `src/db/repos/eventsRepo.ts` & `src/features/calendar/useEvents.ts`:**
   - Tambahkan mapper `rowToEvent(row)` (snake_case → camelCase, `0|1` → boolean).
   - `listEventsInRange(fromIso, toIso): Promise<CalendarEvent[]>` (`WHERE deleted_at IS NULL AND start_time < $2 AND end_time > $1 ORDER BY is_all_day DESC, start_time`).
   - `createLocalEvent(i: LocalEventInput)`, `updateLocalEvent(id, i: LocalEventInput)` (`WHERE id = $... AND source = 'local'`), `softDeleteLocalEvent(id)` (`SET deleted_at = $1, updated_at = $1 WHERE id = $2 AND source = 'local'`). Untuk `isAllDay`, start = 00:00 lokal dan end = 00:00 lokal hari berikutnya.
   - Tambahkan stub kontrak M2 `upsertExternalEvents(...)` yang melempar `new Error('M2')` dengan signature sesuai §5.5.
   - `useAgenda(selectedDate)` di `useEvents.ts`: query range `selectedDate` s/d `addDays(selectedDate, 7)`, kelompokkan per `toLocalDate(new Date(ev.startTime))`, mutasi memanggil `invalidate.events()`.
4. **Komponen Agenda & Dialog (`src/features/calendar/`):**
   - `AgendaItem.tsx`: kolom jam `HH:mm` (`tabular-nums`, `"Sehari"` untuk all-day), batang vertikal 3px (`eventBarKind`), judul (`line-through text-forest-muted` bila `declined`), lokasi, dan ikon `Video` bila ada `meetingUrl` (klik memanggil `openUrl` dari `@tauri-apps/plugin-opener`, `stopPropagation`). Item `source === 'local'` bisa diklik untuk edit; sumber lain read-only.
   - `AgendaList.tsx`: grup per hari dengan header `formatLongId` (tebal untuk `selectedDate`), empty state `"Tidak ada agenda 7 hari ke depan"` + tombol `+ Tambah Event`.
   - `EventDialog.tsx`: mode tambah & edit (dengan tombol Hapus di mode edit), field Judul*, Tanggal (default `selectedDate`), toggle Sehari penuh, Mulai/Selesai (default jam bulat berikutnya +60m), Lokasi, Link rapat. Validasi via `validateEventInput` dengan pesan error inline. Toast `"Event disimpan"` / `"Event dihapus"`.
5. **Integrasi `src/features/home/HomePage.tsx`:**
   - Susun kolom kiri: `MiniCalendar`, `AgendaList`, dan tombol `+ Tambah Event` full-width (`variant="primary"`, ikon `Plus`) di dasar kolom kiri.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] Unit test `eventBar.test.ts` dan `validation.test.ts` seluruhnya lulus.
- [ ] `eventsRepo` menggunakan bound parameter `$1..$n`, soft-delete, mapper camelCase, dan menyertakan stub M2 `upsertExternalEvents`.
- [ ] `AgendaList`, `AgendaItem`, dan `EventDialog` terpasang di kolom kiri `HomePage` tanpa emoji.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `verification_command` berjalan dengan exit code `0`.

### Catatan Verifikasi Manual (Setelah Worker Selesai — Jangan Dijalankan Worker)
- Jalankan `npm run tauri dev`: uji tambah event lokal (termasuk judul berapostrof & link `https://`), cek titik kalender ikut muncul, uji error inline saat jam selesai ≤ mulai, uji edit & hapus event, dan cek buka link rapat di browser default.
