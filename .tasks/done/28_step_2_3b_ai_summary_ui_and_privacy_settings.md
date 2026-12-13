---
task_id: T28
title: "Step 2.3b — Tombol Ringkas AI On-Demand (Copy Prompt & BYOK) + Settings Privasi & AI"
depends_on:
  - T26
  - T27
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/features/email/AiSummaryDialog.tsx"
  - "src/features/email/EmailDigestCard.tsx"
  - "src/features/email/EmailDigestPanel.tsx"
  - "src/features/email/useEmailDigests.ts"
  - "src/features/settings/IntegrationsSection.tsx"
verification_command: "npm run typecheck && npm run test && npm run build"
---

## 1. Tujuan Mikro
Menghubungkan aksi manual **`Ringkas AI`** pada setiap kartu email digest untuk kedua mode (1-Click Copy Masked Prompt + unmask hasil tempelan, maupun panggilan langsung BYOK Cloud API dengan unmask otomatis ke `ai_summary`), serta melengkapi Settings Integrasi dengan konfigurasi `custom_sensitive_keywords`, mode AI, dan penyimpanan API key di Windows Credential Manager.

## 2. Konteks & Referensi (Read-Only)
- `tech_spec.md` (§4.C Lapis 2 — Selective Masked AI On-Demand, §6 Step 2.3 DoD).
- `plan_m0_m1.md` (§4.4 Kunci `app_settings`: `privacy.custom_sensitive_keywords`, `ai.mode`, `ai.provider`).
- `DESIGN.md` — Palet token Haven, tanpa hex hardcoded, tanpa em-dash pada teks UI, aksesibilitas keyboard & fokus.
- `src/lib/piiMasker.ts`, `src/db/repos/emailRepo.ts`, `src/db/repos/settingsRepo.ts`, `src/components/ui/Dialog.tsx`, `src/components/ui/Select.tsx`.

## 3. Instruksi Implementasi Detail
1. **Perbarui `src/features/email/useEmailDigests.ts`:**
   - Tambahkan hook `usePrivacyAiSettings()` yang membaca `privacy.custom_sensitive_keywords` (JSON `string[]`, default `[]`), `ai.mode` (`"copy"` | `"byok"`, default `"copy"`), dan `ai.provider` (`"gemini"` | `"openai"`, default `"gemini"`).
   - Tambahkan mutasi `useSaveAiSummary()` yang memanggil `saveAiSummary(digestId, summary)` lalu `invalidate.emails()`.
2. **Buat `src/features/email/AiSummaryDialog.tsx`:**
   - Dibuka secara manual ketika user menekan tombol **`Ringkas AI`** di kartu email (TIDAK pernah berjalan otomatis).
   - Sumber teks diambil dari `digest.cleanedBody || digest.extractiveSummary`, lalu diproses secara lokal melalui `buildMaskedSummaryPrompt()`.
   - Tampilkan ringkasan jumlah item yang disamarkan (mis. `2 email, 1 nominal, 3 entitas disamarkan`) dan pratinjau teks ter-mask (*collapsible* atau area baca-saja) agar user yakin tidak ada data sensitif bocor.
   - **Mode `copy` (default):**
     - Tombol utama **`Salin Prompt Tersamar`** (`navigator.clipboard.writeText(prompt)` + toast sukses).
     - Textarea opsional **"Tempel hasil ringkasan di sini"** + tombol **`Buka Samaran & Simpan`**: menjalankan `unmaskSensitiveText()` secara lokal lalu menyimpannya ke `email_digests.ai_summary`.
   - **Mode `byok`:**
     - Tombol **`Ringkas dengan AI`** memanggil `invoke<string>("summarize_masked_email", { provider, maskedPrompt: prompt })`, menjalankan `unmaskSensitiveText()` pada respons, menampilkan hasil, dan menyimpannya ke `email_digests.ai_summary`.
     - Jika mengembalikan `"API_KEY_MISSING"`, tampilkan pesan singkat dengan tautan langsung ke Settings -> Integrasi (`openSettings("integrations")`).
3. **Sambungkan tombol `Ringkas AI` di `EmailDigestCard.tsx` & `EmailDigestPanel.tsx`:**
   - Tambahkan tombol **`Ringkas AI`** (ikon `Sparkles`) pada setiap kartu digest; jika `digest.aiSummary` sudah ada, tampilkan blok ringkasan AI yang rapi dengan label `"Ringkasan AI"` dan tombol **`Ringkas Ulang`**.
   - Kelola state `activeAiDigest` di `EmailDigestPanel.tsx` untuk membuka `AiSummaryDialog`.
4. **Lengkapi `src/features/settings/IntegrationsSection.tsx`:**
   - Tambahkan sub-seksi **Privasi & Ringkas AI (Lapis 2)** di bawah pengaturan `.ics`:
     - **Kata Kunci Sensitif Kustom (`privacy.custom_sensitive_keywords`):** input tambah kata/frasa (mis. nama proyek/kontraktor/situs internal) + daftar chip yang bisa dihapus.
     - **Mode Ringkas AI (`ai.mode`):** pilihan `Salin Prompt Tersamar (Gratis, Tanpa API)` vs `BYOK Cloud API`.
     - Jika mode `byok`: pilih provider (`Gemini Flash` / `OpenAI mini`), status kunci via `invoke<boolean>("has_ai_api_key", { provider })` (`Tersimpan di Windows Credential Manager` / `Belum diatur`), input tipe `password` + tombol **`Simpan Kunci`** (`set_ai_api_key`) dan tombol **`Hapus Kunci`** (`delete_ai_api_key`). Pastikan input dikosongkan segera setelah tersimpan.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] Tombol `Ringkas AI` hanya berjalan manual per kartu dan menampilkan jumlah data sensitif yang disamarkan sebelum keluar dari perangkat.
- [ ] Mode `copy` menyalin prompt tersamar ke clipboard dan mampu meng-unmask serta menyimpan hasil tempelan ke `email_digests.ai_summary`.
- [ ] Mode `byok` memanggil command Rust, meng-unmask hasil secara lokal, dan menyimpannya ke `email_digests.ai_summary`.
- [ ] Settings Integrasi menyimpan `custom_sensitive_keywords`, `ai.mode`, `ai.provider` di `app_settings` dan API key secara eksklusif di Windows Credential Manager.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `npm run typecheck && npm run test && npm run build` berjalan dengan exit code `0`.