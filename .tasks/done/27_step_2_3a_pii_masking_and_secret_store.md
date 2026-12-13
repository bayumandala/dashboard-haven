---
task_id: T27
title: "Step 2.3a — Engine Local PII Masking/Unmasking, Windows Credential Store & BYOK Command"
depends_on:
  - T25
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src-tauri/Cargo.toml"
  - "src-tauri/Cargo.lock"
  - "src-tauri/src/secrets.rs"
  - "src-tauri/src/ai_summary.rs"
  - "src-tauri/src/lib.rs"
  - "src/types/ipc.ts"
  - "src/lib/piiMasker.ts"
  - "src/lib/piiMasker.test.ts"
verification_command: "npm run typecheck && npm run test && cargo test --manifest-path src-tauri/Cargo.toml && cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings"
---

## 1. Tujuan Mikro
Membangun engine Local PII Masking & Unmasking di frontend (alamat email, telepon, nominal/angka sensitif, dan kata kunci kustom) beserta generator prompt terstruktur, serta menambahkan penyimpanan API key aman di Windows Credential Manager dan command Rust BYOK untuk memanggil Gemini Flash / OpenAI mini tanpa mengekspos API key ke WebView atau SQLite.

## 2. Konteks & Referensi (Read-Only)
- `tech_spec.md` (§4.C Lapis 2 — Selective Masked AI On-Demand).
- `plan_m0_m1.md` (§4.4 Kunci `app_settings`: `privacy.custom_sensitive_keywords`, `ai.mode`, `ai.provider`).
- `src-tauri/Cargo.toml` & `src-tauri/src/lib.rs` — Daftar crate dan command Tauri saat ini.

## 3. Instruksi Implementasi Detail
1. **Buat `src/lib/piiMasker.ts` dan `src/lib/piiMasker.test.ts`:**
   - Ekspor:
     - `export interface MaskResult { maskedText: string; replacements: Record<string, string>; stats: { emails: number; phones: number; amounts: number; keywords: number } }`
     - `maskSensitiveText(input: string, customKeywords: string[]): MaskResult`:
       - Urutan masking deterministik (menghindari tumpang tindih):
         1. `customKeywords` (urutkan dari terpanjang ke terpendek, case-insensitive, word/phrase boundary aman) -> `[ENTITAS_1]`, `[ENTITAS_2]`, dst. Nilai identik memakai token yang sama.
         2. Alamat email -> `[EMAIL_1]`, `[EMAIL_2]`, dst.
         3. Nominal uang / angka finansial (`Rp`, `IDR`, `USD`, `$`, `juta`, `miliar`, `ribu` dengan angka, atau format ribuan `1.500.000` / `1,500,000`) -> `[NOMINAL_1]`, dst.
         4. Nomor telepon (pola `+62`/`08`/format internasional 9–15 digit) -> `[TELP_1]`, dst.
     - `unmaskSensitiveText(text: string, replacements: Record<string, string>): string` — mengganti semua token `[EMAIL_n]`, `[TELP_n]`, `[NOMINAL_n]`, `[ENTITAS_n]` kembali ke nilai asli.
     - `buildMaskedSummaryPrompt(params: { senderName: string; subject: string; body: string; customKeywords: string[] }): { prompt: string; mask: MaskResult }` — menyamarkan gabungan metadata & isi email, lalu membungkusnya dalam prompt ringkas Bahasa Indonesia (meminta ringkasan 2–3 poin: Inti, Aksi/Keputusan, Tenggat, dan menegaskan agar token `[...]` dipertahankan apa adanya).
   - Unit test `piiMasker.test.ts`: uji masking semua 4 kategori, konsistensi token duplikat, prioritas keyword terpanjang, round-trip `mask -> unmask`, dan `buildMaskedSummaryPrompt` tidak lagi mengandung nilai sensitif mentah.
2. **Tambahkan penyimpanan kredensial Windows (`src-tauri/src/secrets.rs`):**
   - Tambahkan crate `keyring = { version = "3", features = ["windows-native"] }` (untuk target Windows) di `src-tauri/Cargo.toml`.
   - Gunakan service name konstan `"com.haven.app.ai"` dan account key `"gemini"` / `"openai"` (validasi whitelist provider).
   - Ekspor helper internal Rust `get_provider_key(provider: &str) -> Result<Option<String>, String>` (JANGAN pernah mengekspos raw API key ke command frontend).
   - Ekspor command Tauri:
     - `set_ai_api_key(provider: String, api_key: String) -> Result<(), String>`
     - `has_ai_api_key(provider: String) -> Result<bool, String>`
     - `delete_ai_api_key(provider: String) -> Result<(), String>`
3. **Tambahkan command BYOK (`src-tauri/src/ai_summary.rs`):**
   - Gunakan `tauri_plugin_http::reqwest` (sudah tersedia lewat `tauri-plugin-http` dari T23, tanpa menambah TLS stack baru).
   - Command `#[tauri::command] pub async fn summarize_masked_email(provider: String, masked_prompt: String) -> Result<String, String>`:
     - Ambil API key dari `secrets::get_provider_key(&provider)`. Jika tidak ada, kembalikan `"API_KEY_MISSING"`.
     - Validasi panjang `masked_prompt` (maks 8.000 karakter) dan timeout HTTP 25 detik.
     - Jika `provider == "gemini"`: POST ke endpoint Gemini Flash (`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent`) dengan header `x-goog-api-key` dan ekstrak teks kandidat pertama.
     - Jika `provider == "openai"`: POST ke `https://api.openai.com/v1/chat/completions` dengan model `"gpt-4o-mini"` dan ekstrak `choices[0].message.content`.
     - Jangan pernah mencatat `api_key` atau `masked_prompt` ke log error.
   - Tambahkan unit test Rust untuk validasi whitelist provider dan parser respons JSON Gemini & OpenAI.
   - Daftarkan semua command baru di `src-tauri/src/lib.rs` dan tipe IPC di `src/types/ipc.ts`.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] `maskSensitiveText` menyamarkan email, telepon, nominal, dan `customKeywords` secara deterministik dan `unmaskSensitiveText` mengembalikannya akurat.
- [ ] API key BYOK disimpan aman di Windows Credential Manager dan tidak pernah tersimpan di SQLite atau dikembalikan ke WebView.
- [ ] `summarize_masked_email` mendukung provider `"gemini"` dan `"openai"` dengan validasi dan unit test parser respons.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `npm run typecheck && npm run test && cargo test --manifest-path src-tauri/Cargo.toml && cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings` berjalan dengan exit code `0`.