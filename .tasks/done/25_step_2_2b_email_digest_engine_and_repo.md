---
task_id: T25
title: "Step 2.2b — Engine Lapis 1 Email Digest (Smart Extractive), Migrasi 002 & emailRepo"
depends_on:
  - T23
  - T24
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/db/migrations/002_m2_email_body.sql"
  - "src/db/migrations/index.ts"
  - "src/types/domain.ts"
  - "src/lib/emailDigest.ts"
  - "src/lib/emailDigest.test.ts"
  - "src/db/repos/emailRepo.ts"
  - "src/db/repos/tasksRepo.ts"
  - "src/app/queryClient.ts"
  - "src/integrations/syncRegistry.ts"
verification_command: "npm run typecheck && npm run test"
---

## 1. Tujuan Mikro
Membangun engine pemrosesan email Lapis 1 (*Outlook-Native Smart Extractive*: deduplikasi thread, klasifikasi metadata-first, corporate noise stripper, dan extractive summary 1–2 kalimat verbatim) beserta unit test, menambahkan kolom `cleaned_body` lewat migrasi `002`, membuat `emailRepo.ts`, dan mendaftarkan sumber sync `email-outlook` nyata ke `syncRegistry`.

## 2. Konteks & Referensi (Read-Only)
- `tech_spec.md` (§4.C Lapis 1 — Outlook-Native Smart Extractive, §5.B `email_digests`).
- `plan_m0_m1.md` (§5.5 Kontrak M2.2 `emailRepo`).
- `src/db/migrations/001_init.sql` — Skema awal `email_digests` dan `tasks.source_email_id`.
- `src/db/migrate.ts` — Cara kerja runner migrasi berbasis `MIGRATIONS`.
- `src/integrations/email/OutlookComProvider.ts` — Provider email dari T24.

## 3. Instruksi Implementasi Detail
1. **Migrasi `002` (`src/db/migrations/002_m2_email_body.sql` & `index.ts`):**
   - Tambahkan kolom opsional `cleaned_body TEXT` ke `email_digests` untuk menyimpan teks bersih hasil noise stripper (maks 4.000 karakter) agar fitur `Ringkas AI` di T27–T28 tetap berjalan secara offline tanpa re-fetch Outlook.
   - Daftarkan `{ version: 2, name: "m2_email_body", sql: m2EmailBody002 }` di `src/db/migrations/index.ts`.
2. **Perbarui `src/types/domain.ts`:**
   - Tambahkan `EmailCategory = "Action" | "FYI" | "Schedule"`, `EmailTriageStatus = "pending" | "task_created" | "archived"`, dan interface `EmailDigest` (termasuk `cleanedBody: string | null`, `linkedProjectName?: string | null`).
3. **Buat `src/lib/emailDigest.ts` dan `src/lib/emailDigest.test.ts`:**
   - Ekspor:
     - `stripCorporateNoise(rawBody: string): string` — memotong blok quoted reply (`-----Original Message-----`, pola `From: ... Sent: ...`, garis kutipan `>`), menghapus salam pembuka/penutup standar ID/EN (`Dear ...`, `Halo ...`, `Best regards`, `Terima kasih`, `Salam`), signature kantor, dan legal disclaimer (`CONFIDENTIALITY NOTICE`, `Pemberitahuan Kerahasiaan`, dll.).
     - `classifyEmail(email: RawEmail, cleanedBody: string, userEmail?: string | null): EmailCategory` —
       - Prioritas 1 (`Schedule`): `messageClass` diawali `IPM.Schedule.Meeting` atau `hasCalendarAttachment === true`.
       - Prioritas 2 (`Action`): skor berbobot dari user di `to` vs `cc`, `flagStatus > 0`, `importance === 2`, adanya tanda tanya `?`, serta kamus frasa permintaan/approval/tenggat ID & EN (`mohon review`, `mohon approval`, `tolong kirim`, `deadline`, `paling lambat`, `jatuh tempo`, `please confirm`, `action required`, `kindly review`, `need your input`, dll.).
       - Default: `FYI`.
     - `extractSummary(cleanedBody: string, subject: string): string` — pecah kalimat, beri skor kalimat yang mengandung kata kunci aksi/keputusan/tenggat/angka/tanda tanya, ambil **1–2 kalimat inti secara verbatim** (maks ~280 karakter); jika body kosong, fallback ke `subject`.
     - `buildEmailDigests(rawEmails: RawEmail[], userEmail?: string | null): ProcessedEmailDigest[]` — kelompokkan berdasarkan `conversationId` (fallback `entryId` jika null), simpan pesan dengan `receivedAt` terbaru + `threadCount` jumlah pesan dalam thread, urutkan `receivedAt DESC`.
   - Unit test di `emailDigest.test.ts`: uji deduplikasi thread, klasifikasi `Schedule`/`Action`/`FYI`, penghapusan quoted reply + signature + disclaimer ID/EN, dan ekstraksi kalimat inti verbatim tanpa basa-basi pembuka.
4. **Buat `src/db/repos/emailRepo.ts` dan perbarui `tasksRepo.ts`:**
   - `emailRepo.ts`:
     - `upsertDigests(items: ProcessedEmailDigest[]): Promise<{ inserted: number; updated: number }>` — upsert berdasarkan `entry_id` (dan jika ada baris lama pada `conversation_id` yang sama, perbarui/ganti tanpa menghilangkan `triage_status`, `linked_project_id`, atau `ai_summary` yang sudah dikerjakan user).
     - `listDigests(filter?: { category?: EmailCategory | "Semua"; includeArchived?: boolean }): Promise<EmailDigest[]>` — join `projects` untuk mengambil nama proyek tertaut, urutkan `received_at DESC`.
     - `setTriage(id: ID, status: EmailTriageStatus): Promise<void>`.
     - `linkProject(id: ID, projectId: ID | null): Promise<void>`.
     - `saveAiSummary(id: ID, summary: string): Promise<void>`.
   - Di `src/db/repos/tasksRepo.ts`, tambahkan opsional `sourceEmailId?: ID | null` pada `NewTaskInput` dan simpan ke kolom `source_email_id` pada `createTask()`.
5. **Perbarui `src/app/queryClient.ts` dan `src/integrations/syncRegistry.ts`:**
   - Tambahkan `qk.emailDigests = (cat: EmailCategory | "Semua") => ["emails", "digests", cat] as const` dan `invalidate.emails = () => inv(["emails"], ["reminders"])` di `queryClient.ts`.
   - Di `syncRegistry.ts`, daftarkan sumber nyata `"email-outlook"`:
     - Panggil `outlookComProvider.fetchRecentEmails(48)` -> `buildEmailDigests()` -> `upsertDigests()`.
     - Jika `OutlookNotRunningError`, simpan state `"offline"` (bukan `"error"`) agar ikon `[☁]` tetap netral dan cache SQLite tetap tampil.
     - Simpan `sync.email-outlook.last_at` / `sync.email-outlook.last_error` dan panggil `invalidate.emails()` serta `invalidate.sync()`.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] Migrasi `002_m2_email_body.sql` terdaftar di `MIGRATIONS` dan menambah `cleaned_body` ke `email_digests`.
- [ ] Engine Lapis 1 melakukan deduplikasi thread, klasifikasi `Schedule`/`Action`/`FYI`, pembersihan noise korporat, dan extractive summary 1–2 kalimat verbatim.
- [ ] `emailRepo` mendukung upsert non-destruktif terhadap status triage, list, setTriage, linkProject, dan saveAiSummary.
- [ ] Sumber `email-outlook` terdaftar di `syncRegistry` dengan graceful fallback `offline` jika Outlook tertutup.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `npm run typecheck && npm run test` berjalan dengan exit code `0`.