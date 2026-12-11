---
task_id: T06
title: "Step 1.2a — Quick Capture Bar, Ctrl+K In-App & Ctrl+Alt+K Global"
depends_on:
  - T05
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src-tauri/Cargo.toml"
  - "src-tauri/Cargo.lock"
  - "src-tauri/src/lib.rs"
  - "src-tauri/src/shortcut.rs"
  - "src-tauri/src/window.rs"
  - "src-tauri/src/runtime.rs"
  - "src-tauri/capabilities/default.json"
  - "src/types/ipc.ts"
  - "src/db/repos/tasksRepo.ts"
  - "src/features/tasks/QuickCaptureBar.tsx"
  - "src/features/tasks/useCaptureShortcuts.ts"
  - "src/features/tasks/useTasks.ts"
  - "src/hooks/useTauriEvent.ts"
  - "src/stores/uiStore.ts"
  - "src/features/settings/DiagnosticsSection.tsx"
  - "src/features/home/HomePage.tsx"
  - "src/app/AppShell.tsx"
verification_command: "npm run typecheck && npm run test && cargo test --manifest-path src-tauri/Cargo.toml && cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings"
---

## 1. Tujuan Mikro
Menambahkan Quick Capture Bar di puncak kolom tengah untuk menyimpan tugas cepat ke Inbox (`Enter`) atau Hari Ini (`Shift+Enter` / tombol `+ Tugas`), lengkap dengan shortcut `Ctrl+K` (in-app) dan `Ctrl+Alt+K` (global via Rust) beserta perilaku `Esc` hide yang aman dan status shortcut di Settings → Diagnostik.

## 2. Konteks & Referensi (Read-Only)
- `plan_m0_m1.md` (§5.2–§5.4, §6 Step 1.2a) — Spesifikasi `shortcut.rs`, `window.rs`, `runtime.rs`, izin capability window, `tasksRepo.createTask`, dan interaksi `Esc`.
- `src-tauri/src/lib.rs`, `src/stores/uiStore.ts`, `src/features/settings/DiagnosticsSection.tsx`, `src/app/AppShell.tsx` — File yang dimodifikasi.

## 3. Instruksi Implementasi Detail
1. **Instal paket Rust Step 1.2a:**
   - Tambahkan `tauri-plugin-global-shortcut = "2"` di `src-tauri/Cargo.toml` pada target desktop (`[target.'cfg(not(any(target_os = "android", target_os = "ios")))'.dependencies]`).
2. **Rust (`src-tauri/src/` & `capabilities/`):**
   - `src-tauri/src/window.rs`: `pub fn show_main(app: &AppHandle, summon_capture: bool)` mengambil `get_webview_window("main")`, memanggil `unminimize()`, `show()`, `set_focus()`, dan bila `summon_capture` true, emit `"quick-capture://summon"` ke `"main"`. Log error via `eprintln!` tanpa panic.
   - `src-tauri/src/runtime.rs`: `RuntimeStatus(Mutex<RuntimeInner>)` menyimpan `global_shortcut_registered: bool` & `global_shortcut_error: Option<String>`, serta `#[tauri::command] pub fn get_runtime_status(state: State<'_, RuntimeStatus>) -> RuntimeStatusDto` (`#[serde(rename_all = "camelCase")]`).
   - `src-tauri/src/shortcut.rs`: `summon_shortcut()` (`Ctrl+Alt+K`), `plugin()` (handler `ShortcutState::Pressed` → `window::show_main(app, true)`), dan `register(app)` yang mendaftarkan shortcut lalu menyimpan hasil `Ok`/`Err` ke `RuntimeStatus` **tanpa** menggagalkan startup aplikasi jika bentrok dengan aplikasi lain.
   - `src-tauri/src/lib.rs`: pasang `.plugin(shortcut::plugin())`, `.manage(runtime::RuntimeStatus::default())`, panggil `shortcut::register(app.handle())` di `setup`, dan daftarkan `runtime::get_runtime_status` di `invoke_handler`.
   - `src-tauri/capabilities/default.json`: tambahkan `"core:window:allow-hide"`, `"core:window:allow-show"`, `"core:window:allow-set-focus"`, `"core:window:allow-unminimize"`.
3. **Hook & Store TS:**
   - `src/hooks/useTauriEvent.ts`: hook generik untuk `listen<T>(event, handler)` dari `@tauri-apps/api/event` dengan cleanup rapi.
   - `src/stores/uiStore.ts`: tambahkan `captureFocusNonce`, `summonedByHotkey`, `requestCaptureFocus(source: 'ctrl-k' | 'hotkey')` (increment nonce, set `summonedByHotkey = source === 'hotkey'`, set `activeTab = 'home'`), dan `clearSummon()`.
4. **Repo & Komponen Quick Capture (`src/db/repos/tasksRepo.ts`, `src/features/tasks/`):**
   - `tasksRepo.ts`: `ValidationError`, mapper `rowToTask`, dan `createTask(i: NewTaskInput): Promise<Task>` (default `priority = 'Inbox'`, `dueDate = null`, `importance = 'Med'`, `estMinutes = 30`). Trim judul; jika kosong/spasi saja lempar `ValidationError('title')` sebelum menyentuh SQL; `sort_order = (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM tasks)`.
   - `useTasks.ts`: mutation `useCreateTask()` yang memanggil `invalidate.tasks()` saat sukses.
   - `useCaptureShortcuts.ts` (pasang sekali di `src/app/AppShell.tsx`): tangkap `Ctrl+K` (bukan `Alt`/`Shift`, abaikan bila ada `[role="dialog"]` terbuka) → `preventDefault()` + `requestCaptureFocus('ctrl-k')`; dengarkan event Rust `'quick-capture://summon'` → `requestCaptureFocus('hotkey')`.
   - `QuickCaptureBar.tsx`: input `maxLength={500}` dengan placeholder `"Tangkap ide / tugas cepat… (Ctrl+K)"` + tombol `+ Tugas`. `Enter` simpan ke Inbox (toast `"Masuk Inbox"`), `Shift+Enter` atau klik `+ Tugas` simpan ke Hari Ini (`priority: 'Reguler', dueDate: today`, toast `"Ditambahkan ke hari ini"`). Input kosong/spasi diabaikan tanpa error merah. Observe `captureFocusNonce` untuk `focus()` + `select()`. Pada `Escape`: bila `summonedByHotkey` → `getCurrentWindow().hide()` + `clearSummon()`; selain itu `blur()`. Pada `onBlur` → `clearSummon()`.
5. **Integrasi UI:**
   - `src/features/home/HomePage.tsx`: pasang `QuickCaptureBar` di puncak kolom tengah.
   - `src/features/settings/DiagnosticsSection.tsx`: tampilkan status shortcut global dari `invoke<RuntimeStatus>('get_runtime_status')` (`Terdaftar` atau pesan gagal).

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] `shortcut.rs`, `window.rs`, dan `runtime.rs` terkompilasi bersih tanpa peringatan `clippy -D warnings`.
- [ ] Kegagalan registrasi `Ctrl+Alt+K` dicatat di `RuntimeStatus` dan tidak membuat app gagal start.
- [ ] `tasksRepo.createTask` memvalidasi judul kosong dan memakai bound parameter SQL.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `verification_command` berjalan dengan exit code `0`.

### Catatan Verifikasi Manual (Setelah Worker Selesai — Jangan Dijalankan Worker)
- Jalankan `npm run tauri dev`: uji `Enter` (Inbox) dan `Shift+Enter` / `+ Tugas` (Hari Ini), uji `Ctrl+K` di dalam app (dan pastikan tidak memicu dari app lain), uji `Ctrl+Alt+K` saat Haven diminimize → ketik + `Enter` → `Esc` (jendela hide), uji `Esc` pada sesi normal (hanya blur, tidak hide), dan cek status "Shortcut global: Terdaftar" di Settings → Diagnostik.
