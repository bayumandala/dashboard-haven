---
task_id: T23
title: "Step 2.1b — Fetch Dual .ics (tauri-plugin-http), Settings Integrasi & Sync Hub Aktif"
depends_on:
  - T22
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "package.json"
  - "package-lock.json"
  - "src-tauri/Cargo.toml"
  - "src-tauri/Cargo.lock"
  - "src-tauri/src/lib.rs"
  - "src-tauri/capabilities/default.json"
  - "src/app/queryClient.ts"
  - "src/integrations/calendar/IcsCalendarProvider.ts"
  - "src/integrations/syncRegistry.ts"
  - "src/features/sync/useExternalSync.ts"
  - "src/features/sync/SyncHubPopover.tsx"
  - "src/features/settings/IntegrationsSection.tsx"
  - "src/features/settings/sections.ts"
  - "src/components/layout/SyncButton.tsx"
  - "src/app/AppShell.tsx"
verification_command: "npm run typecheck && npm run test && cargo test --manifest-path src-tauri/Cargo.toml && cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings"
---

## 1. Tujuan Mikro
Menghubungkan penarikan feed `.ics` Outlook & Google melalui `tauri-plugin-http`, menambahkan seksi pengaturan Integrasi (input URL `.ics`), mendaftarkan 2 sumber kalender nyata ke `syncRegistry`, serta mengaktifkan status live dan tombol `Sync Semua Sekarang` pada popover `[☁]`.

## 2. Konteks & Referensi (Read-Only)
- `tech_spec.md` (§4.A Dual `.ics` Feed, §5.D Unified Sync & Health Hub).
- `plan_m0_m1.md` (§4.4 Kunci `app_settings`: `ics.outlook_url`, `ics.google_url`, `sync.<sourceId>.last_at`, `sync.<sourceId>.last_error`; §5.5 `CalendarProvider` & `SyncSource`).
- `DESIGN.md` — Palet token warna, tanpa warna hex hardcoded, tanpa karakter em-dash pada teks UI, target sentuh minimal 44px di mobile.
- `src/integrations/calendar/CalendarProvider.ts`, `src/lib/icsParser.ts`, `src/db/repos/eventsRepo.ts`, `src/features/settings/BackupSection.tsx` (referensi gaya layout Settings).

## 3. Instruksi Implementasi Detail
1. **Pasang `tauri-plugin-http`:**
   - Jalankan `npm install @tauri-apps/plugin-http` dan `cargo add tauri-plugin-http --manifest-path src-tauri/Cargo.toml`.
   - Daftarkan `.plugin(tauri_plugin_http::init())` di `src-tauri/src/lib.rs`.
   - Di `src-tauri/capabilities/default.json`, tambahkan izin HTTP terbatas untuk `https://**` (`{ "identifier": "http:default", "allow": [{ "url": "https://**" }] }`).
2. **Buat `src/integrations/calendar/IcsCalendarProvider.ts`:**
   - Implementasikan `CalendarProvider` untuk `"outlook"` (`ics.outlook_url`) dan `"google"` (`ics.google_url`).
   - Normalisasi skema `webcal://` menjadi `https://`; tolak protokol selain `https://` dengan error jelas.
   - Fetch menggunakan `fetch` dari `@tauri-apps/plugin-http` dengan timeout 15 detik (`AbortSignal.timeout(15_000)`), validasi respons `BEGIN:VCALENDAR`, lalu parse lewat `parseIcsFeed()`.
   - Ekspor helper `createIcsSyncSource(source: "outlook" | "google"): SyncSource`:
     - Rentang sinkronisasi default: `today - 30 hari` sampai `today + 90 hari`.
     - Simpan hasil ke `upsertExternalEvents()`, catat `sync.<id>.last_at` dan kosongkan `sync.<id>.last_error` saat sukses.
     - Saat gagal jaringan/offline, kembalikan `state: "offline"` atau `"error"` beserta pesan singkat yang tersimpan di `sync.<id>.last_error`, tanpa menghapus cache lama.
     - Panggil `invalidate.events()` dan `invalidate.sync()` setelah sinkronisasi.
3. **Perbarui `src/app/queryClient.ts` dan `src/integrations/syncRegistry.ts`:**
   - Di `queryClient.ts`, tambahkan `qk.syncSources = ["sync-sources"] as const` dan `invalidate.sync = () => inv(["sync-sources"], ["settings"])`.
   - Di `syncRegistry.ts`, ganti registrasi placeholder `"ics-outlook"` dan `"ics-google"` dengan `createIcsSyncSource("outlook")` dan `createIcsSyncSource("google")` (biarkan `"email-outlook"` tetap placeholder sampai T25).
   - Ekspor `syncAllSources(): Promise<SyncSourceStatus[]>` untuk menjalankan sinkronisasi paralel semua sumber yang terkonfigurasi.
4. **Buat `src/features/settings/IntegrationsSection.tsx` & daftarkan di `sections.ts`:**
   - Tambah `SettingsSectionId` `"integrations"` dengan judul `"Integrasi"` di `sections.ts`.
   - Form input URL `.ics` untuk **Kalender Outlook (Kerja)** (`ics.outlook_url`) dan **Kalender Google (Pribadi)** (`ics.google_url`), validasi `https://` atau `webcal://`, tombol **Simpan**, tombol **Hapus**, dan tombol **Uji & Sync** per sumber.
   - Gunakan komponen UI yang ada (`TextField`, `Button`), token Tailwind tema Haven, tanpa em-dash di copy UI.
5. **Aktifkan `SyncHubPopover.tsx`, `SyncButton.tsx`, dan `useExternalSync.ts`:**
   - Di `SyncHubPopover.tsx`, muat status nyata tiap sumber via `useQuery({ queryKey: qk.syncSources, ... })`, tampilkan status dinamis (`Tersinkron <waktu>`, `Belum dikonfigurasi`, `Offline`, atau pesan error singkat), dan aktifkan tombol **`Sync Semua Sekarang`** agar memanggil `syncAllSources()` dengan state loading + toast hasil.
   - Di `SyncButton.tsx`, gunakan `qk.syncSources`.
   - Buat `src/features/sync/useExternalSync.ts`: jalankan sinkronisasi otomatis ringan 5 detik setelah aplikasi terbuka dan setiap 30 menit, lalu panggil hook tersebut di `src/app/AppShell.tsx`.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] `tauri-plugin-http` terpasang di Rust & frontend dengan izin capability `https://**`.
- [ ] User dapat menyimpan URL `.ics` Outlook & Google di Settings -> Integrasi dan menjalankan sinkronisasi ke SQLite.
- [ ] Agenda dari feed `.ics` muncul di `MiniCalendar` dan `AgendaList` sesuai warna batang (`work-confirmed`, `work-tentative`, `personal`).
- [ ] Popover `[☁]` menampilkan status sinkronisasi nyata dan tombol `Sync Semua Sekarang` berfungsi.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `npm run typecheck && npm run test && cargo test --manifest-path src-tauri/Cargo.toml && cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings` berjalan dengan exit code `0`.