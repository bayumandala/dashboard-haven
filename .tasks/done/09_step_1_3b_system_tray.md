---
task_id: T09
title: "Step 1.3b — Windows System Tray, Close-to-Tray & Single Instance"
depends_on:
  - T08
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src-tauri/Cargo.toml"
  - "src-tauri/Cargo.lock"
  - "src-tauri/src/lib.rs"
  - "src-tauri/src/tray.rs"
  - "src-tauri/src/window.rs"
  - "src-tauri/src/timer.rs"
  - "src/features/timer/useTimerBridge.ts"
verification_command: "npm run typecheck && npm run test && cargo test --manifest-path src-tauri/Cargo.toml && cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings"
---

## 1. Tujuan Mikro
Menjadikan Haven berjalan di Windows System Tray: tombol tutup (`X`) menyembunyikan jendela ke tray, klik kiri tray men-toggle jendela, klik kanan menampilkan menu (`Open Dashboard`, `Pause/Resume Timer`, `Quit`), tooltip menampilkan status timer live, dan single-instance mencegah duplikasi proses.

## 2. Konteks & Referensi (Read-Only)
- `plan_m0_m1.md` (§5.2, §6 Step 1.3b) — Kontrak `tray.rs`, `window.rs::on_window_event`, cache `last_tooltip` di `timer.rs`, dan urutan plugin `single-instance`.
- `src-tauri/src/lib.rs`, `src-tauri/src/window.rs`, `src-tauri/src/timer.rs`, `src/features/timer/useTimerBridge.ts` — File yang dimodifikasi.

## 3. Instruksi Implementasi Detail
1. **Update dependensi Rust (`src-tauri/Cargo.toml`):**
   - Aktifkan fitur `"tray-icon"` pada crate `tauri`.
   - Tambahkan `tauri-plugin-single-instance = "2"` pada target desktop (`[target.'cfg(not(any(target_os = "android", target_os = "ios")))'.dependencies]`).
2. **Buat `src-tauri/src/tray.rs`:**
   - Definisikan `pub const TRAY_ID: &str = "main";` dan `pub struct TrayHandles { pub toggle: MenuItem<Wry> }`.
   - `pub fn build(app: &AppHandle) -> tauri::Result<()>`:
     - Buat menu: `open` (`"Open Dashboard"`), `toggle_timer` (`"Pause Timer"`, disabled di awal), separator, `quit` (`"Quit"`). Simpan `TrayHandles` dengan `app.manage(...)`.
     - Bangun `TrayIconBuilder::with_id(TRAY_ID)` memakai `app.default_window_icon()`, tooltip `"Haven — Siap"`, `.menu(&menu)`, `.show_menu_on_left_click(false)`.
     - `on_menu_event`: `open` → `window::show_main(app, false)`, `toggle_timer` → `app.emit("tray://toggle-timer", ())`, `quit` → `app.exit(0)`.
     - `on_tray_icon_event`: `Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. }` → toggle hide/show jendela `main`.
   - `pub fn update(app: &AppHandle, tooltip: &str, status: &str)`: perbarui tooltip tray icon, ubah teks `toggle` menjadi `"Resume Timer"` jika `status == "paused"` selain itu `"Pause Timer"`, dan set `enabled(status != "idle")`.
3. **Update `src-tauri/src/window.rs`:**
   - Tambahkan `pub fn on_window_event(w: &Window, e: &WindowEvent)`: pada `WindowEvent::CloseRequested { api, .. }` untuk jendela berlabel `"main"`, panggil `api.prevent_close()` dan `let _ = w.hide();`. Pada hide pertama per proses (`static HINT_SHOWN: AtomicBool = AtomicBool::new(false)`), tampilkan notifikasi `"Haven tetap berjalan di tray"` dengan body `"Klik kanan ikon tray → Quit untuk keluar penuh."`.
4. **Update `src-tauri/src/timer.rs`:**
   - Di loop `spawn_ticker`, hitung `tooltip_text` dan status saat ini setiap tick, lalu panggil `tray::update(&app, &tooltip, &status)` **hanya jika** nilai `(tooltip, status)` berubah dari tick sebelumnya (cache lokal di thread).
5. **Update `src-tauri/src/lib.rs`:**
   - Pasang `tauri_plugin_single_instance::init(|app, _argv, _cwd| window::show_main(app, false))` **sebagai plugin pertama** pada builder.
   - Di `setup`, panggil `tray::build(app.handle())?;`.
   - Pasang `.on_window_event(window::on_window_event)`.
6. **Update `src/features/timer/useTimerBridge.ts`:**
   - Dengarkan event `'tray://toggle-timer'` via `useTauriEvent` dan panggil `timerStore.getState().togglePause()`.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] `tauri-plugin-single-instance` terpasang sebagai plugin pertama di `lib.rs` dan fitur `tray-icon` aktif.
- [ ] `tray.rs`, `window.rs`, dan `timer.rs` lulus `cargo test` dan `cargo clippy -- -D warnings`.
- [ ] `useTimerBridge.ts` menghubungkan `tray://toggle-timer` ke `togglePause()`.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `verification_command` berjalan dengan exit code `0`.

### Catatan Verifikasi Manual (Setelah Worker Selesai — Jangan Dijalankan Worker)
- Jalankan `npm run tauri dev`: cek ikon tray + tooltip `"Haven — Siap"`, klik `X` (jendela hide + notifikasi petunjuk muncul sekali), klik kiri tray untuk toggle jendela, jalankan timer lalu cek tooltip live + klik kanan `Pause Timer`/`Resume Timer`, uji instance kedua (memfokuskan jendela lama), cek `Ctrl+Alt+K` + `Esc` masih bekerja, dan uji `Quit` benar-benar menutup proses.
