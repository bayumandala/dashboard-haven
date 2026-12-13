---
task_id: T42
title: "P1 Logic, Data Safety, Subprocess Timeouts, and Error Handling"
depends_on:
  - T41
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/features/calendar/EventDetailDialog.tsx"
  - "src/features/email/AiSummaryDialog.tsx"
  - "src/db/client.ts"
  - "src/db/repos/exportRepo.ts"
  - "src-tauri/src/outlook.rs"
  - "src-tauri/src/quota.rs"
  - "src-tauri/src/ai_summary.rs"
  - "src/App.tsx"
  - "src/features/settings/IntegrationsSection.tsx"
verification_command: "npm run typecheck && npm test && cargo test --manifest-path src-tauri/Cargo.toml"
---

## 1. Tujuan Mikro
Menyelesaikan perbaikan logika, keamanan data, timeout subprocess, dan error handling kategori P1 pada frontend dan backend Rust.

## 2. Konteks & Referensi (Read-Only)
- `src/features/calendar/EventDetailDialog.tsx` — `sourceUrl` langsung diteruskan ke `openUrl` tanpa validasi protokol dan tanpa toast error.
- `src/features/email/AiSummaryDialog.tsx` — state `pastedSummary`, `byokResult`, `apiKeyMissing` tidak di-reset saat `open` atau `digest.id` berubah.
- `src/db/client.ts` — `dbInstance = db` di-assign sebelum validasi PRAGMA dan `runMigrations(db)`.
- `src/db/repos/exportRepo.ts` — `dumpAll()` mengekspor semua baris `app_settings` termasuk `ics.outlook_url` dan `ics.google_url`.
- `src-tauri/src/outlook.rs` & `src-tauri/src/quota.rs` — subprocess dipanggil dengan `.output()` tanpa batas waktu.
- `src-tauri/src/ai_summary.rs` — membaca keyring sebelum validasi provider/prompt, memanggil `validate_provider` dua kali, dan membuat `reqwest::Client` baru tiap panggilan.
- `src/App.tsx` — belum ada React `ErrorBoundary`.
- `src/features/settings/IntegrationsSection.tsx` — query `has_ai_api_key` belum menangani `isError`.

## 3. Instruksi Implementasi Detail
1. **`src/features/calendar/EventDetailDialog.tsx`**:
   - Tambahkan helper validasi URL (pakai `new URL(url)` dan pastikan `parsed.protocol === "http:" || parsed.protocol === "https:"`).
   - Buat handler `handleOpenExternal(url: string)` yang memvalidasi `sourceUrl` lalu memanggil `await openUrl(url)`. Bila URL tidak valid atau `openUrl` gagal, tampilkan `toast.error(...)` dari `sonner`.
   - Gunakan `handleOpenExternal` pada tombol buka `sourceUrl` (dan tangani error pada tombol `Map` juga dengan `toast.error`).
2. **`src/features/email/AiSummaryDialog.tsx`**:
   - Tambahkan `useEffect` yang me-reset `pastedSummary` (`""`), `byokResult` (`null`), dan `apiKeyMissing` (`false`) saat `open` atau `digest.id` berubah.
3. **`src/db/client.ts`**:
   - Jangan assign `dbInstance = db` di awal `initDb()`.
   - Bungkus langkah setelah `Database.load(...)` (set/cek PRAGMA, `runMigrations(db)`, `seedDefaultSettings(db)`) dalam `try/catch`: jika gagal, panggil `await db.close().catch(() => {})` lalu lempar ulang error.
   - Assign `dbInstance = db` hanya setelah validasi PRAGMA dan `runMigrations` (serta `seedDefaultSettings`) sukses.
4. **`src/db/repos/exportRepo.ts`**:
   - Tambahkan set `SENSITIVE_SETTING_KEYS = new Set(["ics.outlook_url", "ics.google_url"])`.
   - Saat `table === "app_settings"`, filter keluar baris yang memiliki `key` dalam `SENSITIVE_SETTING_KEYS`.
5. **`src-tauri/src/outlook.rs`**:
   - Tambahkan timeout subprocess 25 detik menggunakan pure stdlib (tidak perlu crate baru): spawn `cmd` dengan `Stdio::piped()` untuk stdout & stderr, baca keduanya di thread terpisah agar buffer pipe tidak deadlock, lalu polling `child.try_wait()` setiap 50ms sampai batas waktu; bila melewati batas waktu, panggil `let _ = child.kill(); let _ = child.wait();` dan kembalikan error timeout.
   - Gunakan helper tersebut di `run_fetch_outlook_emails` dan `run_open_outlook_email`.
6. **`src-tauri/src/quota.rs`**:
   - Tambahkan batas waktu subprocess 20 detik dengan pola yang sama (`Stdio::piped()`, reader thread stdout/stderr, `try_wait()` loop, `child.kill()` + `child.wait()` saat timeout).
   - Terapkan pada pemanggilan `agy` utama maupun fallback `resolve_agy_bin()`.
7. **`src-tauri/src/ai_summary.rs`**:
   - Di `summarize_masked_email`:
     - Panggil `let provider = secrets::validate_provider(&provider)?;` dan `validate_masked_prompt(&masked_prompt)?;` SEBELUM membaca keyring (`secrets::get_provider_key(provider)?`).
     - Hapus panggilan `validate_provider` yang ganda.
     - Pakai ulang `reqwest::Client` melalui `static HTTP_CLIENT: OnceLock<Result<reqwest::Client, String>> = OnceLock::new();` (atau helper `http_client() -> Result<&'static reqwest::Client, String>`).
8. **`src/App.tsx`**:
   - Tambahkan komponen class `ErrorBoundary` (dengan `getDerivedStateFromError`, tampilan fallback rapi memakai token tema Haven, dan tombol `"Muat Ulang"` yang memanggil `window.location.reload()`). Bungkus pohon root aplikasi dengannya.
9. **`src/features/settings/IntegrationsSection.tsx`**:
   - Ambil `isError` dari query `has_ai_api_key` (`useQuery`).
   - Saat `isError` bernilai `true`, tampilkan pesan error yang jelas (mis. `"Gagal memuat status kunci"`) agar teks tidak macet di `"Memuat status kunci…"`.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] `EventDetailDialog.tsx` memvalidasi `sourceUrl` dengan `new URL()` (hanya `http:`/`https:`) dan menampilkan `toast.error` saat gagal.
- [ ] `AiSummaryDialog.tsx` mereset `pastedSummary`, `byokResult`, dan `apiKeyMissing` lewat `useEffect` saat `open` atau `digest.id` berubah.
- [ ] `src/db/client.ts` hanya assign `dbInstance = db` setelah PRAGMA dan `runMigrations` sukses, dan menutup `db` saat gagal.
- [ ] `src/db/repos/exportRepo.ts` mengecualikan `ics.outlook_url` dan `ics.google_url` dari `app_settings` saat `dumpAll()`.
- [ ] `outlook.rs` dan `quota.rs` memiliki timeout subprocess (15–30 detik) dan `child.kill()` saat hang.
- [ ] `ai_summary.rs` memvalidasi provider & prompt sebelum membaca keyring, tidak ada `validate_provider` ganda, dan memakai ulang `reqwest::Client` lewat `OnceLock`.
- [ ] `App.tsx` membungkus root dengan `ErrorBoundary` ber-fallback dan tombol muat ulang.
- [ ] `IntegrationsSection.tsx` menangani `isError` pada query `has_ai_api_key`.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `verification_command` berjalan dengan exit code `0`.
