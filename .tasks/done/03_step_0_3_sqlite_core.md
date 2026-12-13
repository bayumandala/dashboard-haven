---
task_id: T03
title: "Step 0.3 — SQLite Core, Migration Runner & Settings Diagnostics"
depends_on:
  - T02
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
  - "src-tauri/src/paths.rs"
  - "src-tauri/capabilities/default.json"
  - "src/App.tsx"
  - "src/components/layout/TopBar.tsx"
  - "src/stores/uiStore.ts"
  - "src/types/domain.ts"
  - "src/types/ipc.ts"
  - "src/db/client.ts"
  - "src/db/migrate.ts"
  - "src/db/migrations/001_init.sql"
  - "src/db/migrations/index.ts"
  - "src/db/id.ts"
  - "src/db/repos/settingsRepo.ts"
  - "src/lib/dates.ts"
  - "src/lib/dates.test.ts"
  - "src/app/DbGate.tsx"
  - "src/app/queryClient.ts"
  - "src/components/ui/Dialog.tsx"
  - "src/features/settings/SettingsDialog.tsx"
  - "src/features/settings/sections.ts"
  - "src/features/settings/DiagnosticsSection.tsx"
verification_command: "npm run typecheck && npm run test && cargo test --manifest-path src-tauri/Cargo.toml"
---

## 1. Tujuan Mikro
Menghubungkan SQLite via `tauri-plugin-sql` ke path absolut `%LOCALAPPDATA%\com.haven.app\haven.db` dengan validasi PRAGMA (`WAL`, `foreign_keys=1`, `busy_timeout>=5000`), menjalankan migrasi `001_init.sql` (10 tabel + indeks), menyediakan `settingsRepo` + `dates.ts` + `queryClient`, serta `DbGate` dan `SettingsDialog` (section Diagnostik).

## 2. Konteks & Referensi (Read-Only)
- `plan_m0_m1.md` (§4, §4.1, §4.2, §4.4, §5.1–§5.4, §5.6, §6 Step 0.3) — Skema SQL lengkap `001_init.sql`, alur `initDb`, tipe domain & IPC, serta kontrak `queryClient`.
- `src/app/AppShell.tsx` & `src/components/layout/TopBar.tsx` — Integrasi `DbGate` dan tombol Settings.

## 3. Instruksi Implementasi Detail
1. **Instal paket Step 0.3:**
   - `npm install @tauri-apps/plugin-sql @tanstack/react-query @radix-ui/react-dialog`
   - `cargo add tauri-plugin-sql --features sqlite --manifest-path src-tauri/Cargo.toml`
2. **Rust (`src-tauri/`):**
   - `src-tauri/src/paths.rs`: implementasikan `DB_FILENAME = "haven.db"`, `data_dir(app)` (memakai `app.path().app_local_data_dir()` + `create_dir_all`), `db_path(app)`, struct `AppPaths { data_dir, db_path }` dengan `#[serde(rename_all = "camelCase")]`, dan `#[tauri::command] pub fn get_app_paths(app: AppHandle) -> Result<AppPaths, String>`.
   - `src-tauri/src/lib.rs`: daftarkan `.plugin(tauri_plugin_sql::Builder::default().build())` (tanpa `add_migrations`), panggil `paths::data_dir(app.handle())?` di `.setup(...)`, dan register `paths::get_app_paths` di `invoke_handler`.
   - `src-tauri/capabilities/default.json`: tambahkan `"sql:default"` dan `"sql:allow-execute"`.
3. **Tipe & utilitas inti:**
   - `src/types/domain.ts`: tulis seluruh tipe domain inti sesuai `plan_m0_m1.md` §5.1.
   - `src/types/ipc.ts`: definisikan tipe IPC M1 (`AppPaths`, `RuntimeStatus`, `TimerSyncPayload`, `BackupResult`) dan kontrak M3 (`RestoreResult` — kontrak tipe saja, implementasi di M3).
   - `src/db/id.ts`: `export const newId = (): string => crypto.randomUUID();`
   - `src/lib/dates.ts` + `src/lib/dates.test.ts`: implementasikan fungsi murni `toLocalDate`, `todayLocal`, `addDays`, `parseLocalDate`, `localDayBoundsUtc`, `nowIso`, `formatLongId` (via `Intl` `id-ID`) beserta seluruh unit test yang disyaratkan pada Step 0.3 (`TZ=Asia/Makassar`).
4. **Database & Migration (`src/db/`):**
   - `src/db/migrations/001_init.sql`: salin persis skema 10 tabel + seluruh indeks dari `plan_m0_m1.md` §4.
   - `src/db/migrations/index.ts`: ekspor `MIGRATIONS` dengan import `./001_init.sql?raw` (tambahkan `/// <reference types="vite/client" />` jika perlu).
   - `src/db/migrate.ts`: implementasikan `MigrationError` dan `runMigrations(db)` sesuai §4.1 (tabel `schema_migrations`, jalankan tiap migrasi pending dalam satu `execute` `BEGIN; ...; INSERT INTO schema_migrations ...; COMMIT;`, dengan rollback on error).
   - `src/db/client.ts`: implementasikan `DbHealth`, `DbConfigError`, `initDb()`, `getDb()` sesuai §4.2 (ambil `dbPath` via `get_app_paths`, `Database.load('sqlite:' + dbPath)`, set `PRAGMA journal_mode = WAL`, validasi `journal_mode === 'wal'`, `foreign_keys === 1`, `busy_timeout >= 5000`, jalankan `runMigrations`, lalu `seedDefaultSettings()` dengan `INSERT OR IGNORE` untuk `timer.default_minutes=25`, `timer.mute_chime=0`, `timer.state=null`, `backup.keep=7`).
   - `src/db/repos/settingsRepo.ts`: `getSetting`, `setSetting` (upsert), `getJson`, `setJson` memakai bound parameter `$1, $2, ...`.
5. **QueryClient, DbGate & Settings UI:**
   - `src/app/queryClient.ts`: buat `queryClient` (`staleTime: Infinity`, `refetchOnWindowFocus: false`, `retry: 0`), `qk`, dan `invalidate` sesuai §5.4.
   - `src/app/DbGate.tsx`: panggil `initDb()` sekali dengan guard `useRef` (aman StrictMode). Tampilkan splash krem saat loading, kartu error + `dbPath` + tombol Salin detail & Coba lagi saat gagal, dan simpan `DbHealth` ke `queryClient.setQueryData(qk.dbHealth, health)` saat sukses.
   - `src/components/ui/Dialog.tsx`: wrapper Radix Dialog bergaya krem radius `14px` dengan overlay lembut dan tombol tutup aksesibel.
   - `src/stores/uiStore.ts`: tambahkan `settingsOpen`, `settingsSection`, `openSettings(section?)`, `closeSettings()`.
   - `src/features/settings/sections.ts`, `DiagnosticsSection.tsx`, `SettingsDialog.tsx`: registry section (isi awal: `diagnostics`), tampilkan `dbPath`, `schemaVersion`, `journalMode`, `foreignKeys`, `busyTimeout`, dan tombol "Buka folder data" via `openPath(dataDir)` dari `@tauri-apps/plugin-opener`.
   - `src/components/layout/TopBar.tsx`: hubungkan tombol gear ke `openSettings()`.
   - `src/App.tsx`: bungkus tree menjadi `QueryClientProvider > DbGate > AppShell + SettingsDialog + Toaster`.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] `src-tauri/src/paths.rs` mengembalikan path di `app_local_data_dir` (`haven.db`) dan ter-register di `lib.rs`.
- [ ] `001_init.sql` memuat seluruh 10 tabel, constraint `CHECK`, dan indeks sesuai `plan_m0_m1.md` §4.
- [ ] Seluruh unit test di `src/lib/dates.test.ts` lulus (termasuk batas tengah malam WITA dan `formatLongId`).
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `verification_command` berjalan dengan exit code `0`.

### Catatan Verifikasi Manual (Setelah Worker Selesai — Jangan Dijalankan Worker)
- Jalankan `npm run tauri dev` dan verifikasi spike pertama: file `haven.db`, `haven.db-wal`, `haven.db-shm` terbentuk di `%LOCALAPPDATA%\com.haven.app\` (bukan `%APPDATA%`/OneDrive) dan multi-statement migrasi sukses.
- Buka Settings → Diagnostik: cek `journal_mode: wal`, `foreign_keys: 1`, `busy_timeout: 5000`, `Versi skema: 1`, dan tombol "Buka folder data".
- Restart app untuk memastikan tidak ada migrasi ulang (`schema_migrations` tetap 1 baris).
