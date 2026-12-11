---
task_id: T08
title: "Step 1.3a — Engine Focus Timer, Rust Finish Coordinator & Toast"
depends_on:
  - T07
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
  - "src-tauri/src/timer.rs"
  - "src/types/ipc.ts"
  - "src/lib/timerMath.ts"
  - "src/lib/timerMath.test.ts"
  - "src/stores/timerStore.ts"
  - "src/db/repos/focusRepo.ts"
  - "src/db/repos/tasksRepo.ts"
  - "src/components/ui/Popover.tsx"
  - "src/features/timer/TimerPill.tsx"
  - "src/features/timer/StartTimerPopover.tsx"
  - "src/features/timer/useTimerBridge.ts"
  - "src/features/timer/chime.ts"
  - "src/features/tasks/TaskRow.tsx"
  - "src/features/settings/TimerSection.tsx"
  - "src/features/settings/sections.ts"
  - "src/app/AppShell.tsx"
verification_command: "npm run typecheck && npm run test && cargo test --manifest-path src-tauri/Cargo.toml && cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings"
---

## 1. Tujuan Mikro
Membangun engine Focus Timer 25/50 menit berbasis timestamp (`end_ms - Date.now()`) dengan Rust background ticker sebagai otoritas tunggal penyelesaian sesi (mengirim native Windows Toast + event `timer://finished`), suara lonceng WebAudio, pencatatan idempoten ke `focus_sessions` + `tasks.actual_minutes`, hidrasi saat restart, dan pengaturan timer di Settings.

## 2. Konteks & Referensi (Read-Only)
- `plan_m0_m1.md` (§4.4, §5.2, §6 Step 1.3a) — Kontrak `timerStore`, `timerMath`, `timer.rs`, diagram sequence, dan aturan idempotensi.
- `src/features/timer/TimerPill.tsx`, `src/features/tasks/TaskRow.tsx`, `src/features/settings/sections.ts`, `src/app/AppShell.tsx` — Komponen yang diaktifkan.

## 3. Instruksi Implementasi Detail
1. **Instal paket Step 1.3a:**
   - `npm install @radix-ui/react-popover`
   - `cargo add tauri-plugin-notification --manifest-path src-tauri/Cargo.toml`
2. **Logika murni + unit test (`src/lib/timerMath.ts` + `timerMath.test.ts`):**
   - Implementasikan `remainingMs`, `formatMMSS` (ceil detik → `"MM:SS"`), `elapsedMinutes`, dan `hydrateDecision` (`'idle' | 'resume' | 'keep-paused' | 'finalize-completed'`).
   - Tulis seluruh unit test yang disyaratkan pada Step 1.3a.
3. **Rust Timer Coordinator (`src-tauri/src/timer.rs` & `lib.rs`):**
   - `TimerSyncPayload` (`#[serde(rename_all = "camelCase")]`), `TimerState(pub Mutex<TimerInner>)`, `#[tauri::command] pub fn timer_sync(...)`.
   - `spawn_ticker(app: AppHandle)`: thread background loop `sleep(500ms)`. Saat `status == "running" && now_ms >= end_ms && fired_for != session_id`, set `fired_for = session_id`, lepas lock, tampilkan notifikasi via `app.notification().builder().title("Sesi fokus selesai").body(format!("{label} — waktunya istirahat sejenak")).show()`, lalu emit `"timer://finished"` dengan `{ "sessionId": id }`.
   - `pub fn tooltip_text(p: Option<&TimerSyncPayload>, now_ms: i64) -> String` + `#[cfg(test)]` unit test (`None` → `"Haven — Siap"`, running 1_122_000 ms `"Finalisasi data"` → `"Haven — Fokus: 18:42 (Finalisasi data)"`, label 100 char dipotong ke 60 + `…`, serta format paused `"Haven — Jeda: MM:SS (label)"`).
   - `src-tauri/src/lib.rs`: pasang `.plugin(tauri_plugin_notification::init())`, `.manage(timer::TimerState::default())`, panggil `timer::spawn_ticker(app.handle().clone())` di `setup`, dan daftarkan `timer::timer_sync` di `invoke_handler`.
4. **Repo & Audio (`src/db/repos/` & `src/features/timer/chime.ts`):**
   - `tasksRepo.ts`: tambahkan `addActualMinutes(taskId, minutes)`.
   - `focusRepo.ts`: `logSession(s): Promise<boolean>` memakai `INSERT OR IGNORE INTO focus_sessions ...` (`id = sessionId`). Jika `rowsAffected === 1 && taskId`, panggil `tasksRepo.addActualMinutes(taskId, actualMinutes)` dan `invalidate.tasks()`.
   - `chime.ts`: `primeAudio()` (buat/resume `AudioContext` saat gesture klik) dan `playChime()` (2 nada sinus 880→660 Hz, gain 0.15, decay eksponensial 1.2s, tanpa file audio).
5. **Store & Bridge (`src/stores/timerStore.ts`, `src/features/timer/useTimerBridge.ts`):**
   - Implementasikan `start`, `pause`, `resume`, `stop` (catat `completed: false` bila `elapsedMinutes >= 1`), `togglePause`, `onFinished(sessionId)` (idempoten; abaikan bila `sessionId` tidak cocok atau `idle`), dan `hydrate()` (sesuai `hydrateDecision`). Setiap transisi menyimpan snapshot ke `app_settings` (`timer.state`) dan memanggil `invoke('timer_sync', { payload })`. **JS tidak pernah mem-finalize sesi dari tick-nya sendiri.**
   - `useTimerBridge.ts` (pasang di `src/app/AppShell.tsx`): panggil `hydrate()` sekali saat mount dan dengarkan event Rust `'timer://finished'` → `onFinished(sessionId)`.
6. **UI Timer & Settings:**
   - `src/components/ui/Popover.tsx`: wrapper Radix Popover konsisten dengan token `cream`/`sand`/`radius-card`.
   - `StartTimerPopover.tsx`: pilih durasi `25m` / `50m` (sorot default dari `timer.default_minutes`) dan panggil `primeAudio()` sebelum `start`.
   - `TimerPill.tsx`: hidupkan 3 state (`idle`, `running` `bg-sage` + label max 18 char, `paused` `bg-sand` + ikon `Pause`), tick tampilan `setInterval(250)` hanya saat `running && document.visibilityState === 'visible'`, `aria-live="off"`, dan popover kontrol `Mulai`/`Jeda`/`Lanjutkan`/`Hentikan`.
   - `TaskRow.tsx`: aktifkan tombol `▶` dengan `StartTimerPopover`; tugas yang sedang aktif menampilkan ikon `Timer` berdenyut halus (`motion-safe:animate-pulse`); tugas lain disabled dengan tooltip `"Timer sedang berjalan"`.
   - `TimerSection.tsx` + `sections.ts`: tambahkan section `timer` di Settings (durasi default 25/50, toggle `"Bisukan suara lonceng"`, tombol `"Uji suara"`).

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] Unit test `timerMath.test.ts` dan unit test Rust `timer.rs` (`tooltip_text`) seluruhnya lulus.
- [ ] `cargo clippy -- -D warnings` lulus tanpa warning.
- [ ] Penyelesaian sesi hanya dipicu oleh event `timer://finished` dari Rust atau `hydrate()` saat startup, dengan pencatatan `focus_sessions` idempoten (`INSERT OR IGNORE`).
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `verification_command` berjalan dengan exit code `0`.

### Catatan Verifikasi Manual (Setelah Worker Selesai — Jangan Dijalankan Worker)
- Jalankan `npm run tauri dev`: uji mulai timer dari `▶` pada MIT, uji durasi 1 menit sementara via DB (`UPDATE app_settings SET value='1' WHERE key='timer.default_minutes'`) saat jendela diminimize → cek Windows Toast + suara lonceng + baris `focus_sessions` & `tasks.actual_minutes`, uji Jeda/Lanjutkan/Hentikan, uji tutup paksa app (Task Manager) lalu buka ulang sebelum dan sesudah habis, dan uji toggle mute di Settings.
