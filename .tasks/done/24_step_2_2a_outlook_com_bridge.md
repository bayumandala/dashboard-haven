---
task_id: T24
title: "Step 2.2a — Classic Outlook Local COM Bridge (Rust + EmailProvider)"
depends_on: []
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src-tauri/src/outlook.rs"
  - "src-tauri/src/lib.rs"
  - "src/types/ipc.ts"
  - "src/integrations/email/OutlookComProvider.ts"
verification_command: "npm run typecheck && npm run test && cargo test --manifest-path src-tauri/Cargo.toml && cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings"
---

## 1. Tujuan Mikro
Membangun bridge Rust Windows (`outlook.rs`) untuk menarik email Inbox 48 jam terakhir dan membuka email asli via Classic Outlook COM secara senyap (*attach-only*, tanpa membuka jendela terminal), lalu membungkusnya sebagai `OutlookComProvider` yang mengimplementasikan `EmailProvider`.

## 2. Konteks & Referensi (Read-Only)
- `tech_spec.md` (§4.B Email 48 Jam Terakhir — Classic Outlook Local COM Bridge).
- `src-tauri/src/quota.rs` — Referensi pola `Command` dengan `CREATE_NO_WINDOW` (`0x0800_0000`) dan `spawn_blocking` di Windows.
- `src/integrations/email/EmailProvider.ts` — Kontrak interface `EmailProvider`.
- `src/types/integrations.ts` — Kontrak tipe `RawEmail`.

## 3. Instruksi Implementasi Detail
1. **Buat modul Rust `src-tauri/src/outlook.rs` dan daftarkan di `src-tauri/src/lib.rs`:**
   - Definisikan struct respons serialisasi `serde(rename_all = "camelCase")`:
     - `OutlookFetchResponse { status: String, emails: Vec<RawOutlookEmail>, message: Option<String> }` (`status`: `"ok"` | `"outlook_not_running"` | `"error"`).
     - `RawOutlookEmail` dengan field persis cocok `RawEmail` (`entryId`, `conversationId`, `messageClass`, `senderName`, `senderEmail`, `subject`, `receivedAt`, `to`, `cc`, `importance`, `flagStatus`, `hasCalendarAttachment`, `bodyText`).
   - Command 1: `#[tauri::command] pub async fn fetch_outlook_emails(hours: u32) -> Result<OutlookFetchResponse, String>`:
     - Batasi `hours` antara `1..=168` (default aman 48).
     - Jalankan `powershell.exe` dengan argumen `-NoProfile -NonInteractive -ExecutionPolicy Bypass -Command <script>` di `spawn_blocking`, dengan `CREATE_NO_WINDOW` (`0x0800_0000`) pada `#[cfg(windows)]`.
     - Pada non-Windows, kembalikan `status: "outlook_not_running"` dengan pesan sopan agar unit test & build lintas platform tetap bersih.
     - Skrip PowerShell wajib:
       - Mengatur `[Console]::OutputEncoding = [System.Text.Encoding]::UTF8`.
       - Menggunakan `[Runtime.InteropServices.Marshal]::GetActiveObject("Outlook.Application")` (*attach-only*, JANGAN panggil `New-Object -ComObject`). Jika gagal attach, cetak JSON `{"status":"outlook_not_running","emails":[]}` dan exit `0`.
       - Mengambil folder Inbox (`$ns.GetDefaultFolder(6)`), memfilter `.Items.Restrict(...)` untuk rentang `$hours` jam terakhir (maks 150 email terbaru), membaca properti native (`EntryID`, `ConversationID`, `MessageClass`, `SenderName`, `SenderEmailAddress`, `Subject`, `ReceivedTime` dalam ISO UTC `.ToUniversalTime().ToString("o")`, `To`, `CC`, `Importance`, `FlagStatus`, cek lampiran `.ics` untuk `hasCalendarAttachment`), dan memangkas `Body` maksimal 4.000 karakter.
       - Memastikan JSON output valid meski hasil 0 atau 1 item (bungkus eksplisit sebagai array `@(...)`).
   - Command 2: `#[tauri::command] pub async fn open_outlook_email(entry_id: String) -> Result<(), String>`:
     - Validasi `entry_id` tidak kosong dan hanya karakter hex/alphanumeric wajar (anti command-injection; kirim `entry_id` lewat environment variable `HAVEN_OUTLOOK_ENTRY_ID`, BUKAN interpolasi string langsung ke skrip PowerShell).
     - Attach via `GetActiveObject("Outlook.Application")`, panggil `$ns.GetItemFromID($env:HAVEN_OUTLOOK_ENTRY_ID).Display()`. Jika Outlook tutup, kembalikan error terstruktur `"OUTLOOK_NOT_RUNNING"`.
   - Tambahkan unit test Rust di `outlook.rs` untuk validasi `entry_id`, clamp `hours`, dan parsing JSON `OutlookFetchResponse` (termasuk kasus `outlook_not_running` dan 1 email).
   - Daftarkan `outlook::fetch_outlook_emails` dan `outlook::open_outlook_email` di `tauri::generate_handler!` pada `src-tauri/src/lib.rs`.
2. **Perbarui `src/types/ipc.ts`:**
   - Tambahkan interface `OutlookFetchResult` (`status: "ok" | "outlook_not_running" | "error"`, `emails: RawEmail[]`, `message: string | null`).
3. **Buat `src/integrations/email/OutlookComProvider.ts`:**
   - Ekspor error khusus `OutlookNotRunningError` dan class/instance `outlookComProvider: EmailProvider`.
   - `fetchRecentEmails(hours)` memanggil `invoke<OutlookFetchResult>("fetch_outlook_emails", { hours })`; jika `status === "outlook_not_running"`, lempar `OutlookNotRunningError`; jika `"error"`, lempar `Error(res.message)`.
   - `openOriginalEmail(entryId)` memanggil `invoke("open_outlook_email", { entryId })`.
4. **Perbaikan Review T24:**
   - Di `src/integrations/email/OutlookComProvider.ts`: bungkus `invoke("open_outlook_email", { entryId })` di `openOriginalEmail()` dengan `try/catch`; jika `String(err).includes("OUTLOOK_NOT_RUNNING")`, lempar `new OutlookNotRunningError()`, selain itu lempar ulang error aslinya.
   - Di `src-tauri/src/outlook.rs`: gunakan UTF-8 tanpa BOM untuk output PowerShell, pakai filter tanggal DASL atau iterasi `Sort("[ReceivedTime]", $true)` agar aman terhadap format lokal tanggal Windows, kembalikan pesan error asli pada blok `catch` kedua `OPEN_SCRIPT`, dan bungkus pembacaan properti tiap item email dalam `try/catch` agar satu item rusak tidak menggagalkan seluruh batch.
   
## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] `fetch_outlook_emails` menggunakan `GetActiveObject` (attach-only), `CREATE_NO_WINDOW`, output UTF-8, dan pemangkasan body maks 4.000 karakter.
- [ ] `open_outlook_email` melewatkan `entry_id` lewat env var (aman dari PowerShell injection) dan memvalidasi input.
- [ ] `OutlookComProvider` memenuhi interface `EmailProvider` dan membedakan kondisi Outlook tidak berjalan (`OutlookNotRunningError`) dari error lain.
- [ ] Unit test Rust & clippy bersih tanpa warning.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `npm run typecheck && npm run test && cargo test --manifest-path src-tauri/Cargo.toml && cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings` berjalan dengan exit code `0`.