---
task_id: T26
title: "Step 2.2c — UI EmailDigestPanel di Home, Aksi Triage & Pembaruan ReminderHub"
depends_on:
  - T25
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/features/email/useEmailDigests.ts"
  - "src/features/email/EmailDigestCard.tsx"
  - "src/features/email/EmailDigestPanel.tsx"
  - "src/features/home/HomePage.tsx"
  - "src/features/reminders/ReminderHub.tsx"
  - "src/components/layout/NotificationBell.tsx"
verification_command: "npm run typecheck && npm run test"
---

## 1. Tujuan Mikro
Merakit panel **Rangkuman Email 48 Jam** (`EmailDigestPanel`) pada slot M2.2 di `HomePage.tsx` lengkap dengan filter kategori, indikator fallback saat Outlook tertutup, serta tombol aksi triage 1-klik (`Buka Email Asli`, `+ Jadi Tugas`, `+ Kaitkan Proyek`, `Arsipkan`), sekaligus menghapus label `"aktif di M2"` di `ReminderHub`.

## 2. Konteks & Referensi (Read-Only)
- `tech_spec.md` (§4.B–§4.C, §6 Step 2.2 DoD).
- `DESIGN.md` — Palet token (`bg-cream`, `bg-sand`, `bg-sage-soft`, `text-forest`, `text-forest-muted`, `text-warn-text`, `text-danger`), tanpa hex hardcoded, tanpa em-dash, target sentuh mobile >= 44px.
- `src/features/home/HomePage.tsx` — Terdapat komentar `{/* Slot M2.2: EmailDigestPanel */}` tepat di bawah `TodayTasksPanel`.
- `src/features/tasks/TodayTasksPanel.tsx` & `src/features/projects/ProjectsPanel.tsx` — Referensi gaya kartu, header, dan filter radiogroup.
- `src/db/repos/emailRepo.ts`, `src/db/repos/tasksRepo.ts`, `src/features/projects/useProjects.ts`.

## 3. Instruksi Implementasi Detail
1. **Buat `src/features/email/useEmailDigests.ts`:**
   - `useEmailDigests(category: EmailCategory | "Semua")`: query `listDigests({ category, includeArchived: false })` memakai `qk.emailDigests(category)`.
   - `useEmailSyncNow()`: memicu `syncNow()` khusus sumber `"email-outlook"` dari `listSyncSources()` lalu invalidasi query.
   - `useCreateTaskFromEmail()`: membuat tugas baru via `createTask({ title: digest.subject, priority: "Reguler", dueDate: today, projectId: digest.linkedProjectId, sourceEmailId: digest.id })`, lalu `setTriage(digest.id, "task_created")`, invalidasi `tasks` dan `emails`.
   - `useLinkEmailProject()`: memanggil `linkProject(digestId, projectId)` lalu invalidasi `emails`.
   - `useArchiveEmail()`: memanggil `setTriage(digestId, "archived")` lalu invalidasi `emails`.
   - `useOpenOriginalEmail()`: memanggil `outlookComProvider.openOriginalEmail(entryId)` dengan penanganan toast lembut jika `OutlookNotRunningError`.
2. **Buat `src/features/email/EmailDigestCard.tsx`:**
   - Tampilkan lencana kategori (`Action` dengan `bg-danger-soft text-danger`, `Schedule` dengan `bg-sage-soft text-forest`, `FYI` dengan `bg-sand text-forest-muted`), nama pengirim, waktu relatif/jam singkat, lencana jumlah thread jika `threadCount > 1` (mis. `3 pesan`), subjek, dan teks `extractiveSummary` (serta blok `aiSummary` jika sudah terisi).
   - Baris aksi ringkas:
     - **Buka** (ikon `ExternalLink`, membuka email asli di Classic Outlook).
     - **+ Jadi Tugas** (nonaktif / berubah label `Sudah jadi tugas` bila `triageStatus === "task_created"`).
     - **+ Proyek** (menggunakan `Popover` / `Select` memilih proyek aktif dari `useProjectsForSelect()`, menampilkan nama proyek bila sudah tertaut).
     - **Arsipkan** (ikon `Archive`).
     - Siapkan slot prop opsional `extraActions?: ReactNode` untuk tombol `Ringkas AI` yang akan disambungkan di T28.
3. **Buat `src/features/email/EmailDigestPanel.tsx`:**
   - Bungkus dalam `<Card id="email-digest-panel">` dengan `SectionHeader` bertajuk `"Rangkuman Email 48 Jam"` dan tombol refresh kecil di kanan.
   - Tampilkan banner lembut (netral, bukan merah) bila status sumber `"email-outlook"` adalah `"offline"` (mis. *"Classic Outlook sedang tertutup. Menampilkan cache terakhir."*).
   - Filter pill `Semua`, `Action`, `Schedule`, `FYI` (aksesibel `role="radiogroup"`).
   - State kosong informatif bila belum ada email tersinkron atau semua sudah diarsipkan.
4. **Pasang di `HomePage.tsx` dan perbarui `ReminderHub.tsx` + `NotificationBell.tsx`:**
   - Ganti `{/* Slot M2.2: EmailDigestPanel */}` di `HomePage.tsx` dengan `<EmailDigestPanel today={today} />`.
   - Di `ReminderHub.tsx`: hapus prop `hint={counts.actionEmails === 0 ? "aktif di M2" : undefined}`, ubah baris `Email Aksi` menjadi tombol yang memanggil `onActionEmailsClick` (scroll halus ke `#email-digest-panel` di tab Home, sama seperti `scrollToSupportingTasks`).
   - Sambungkan `onActionEmailsClick` di `ReminderHub.tsx` dan `NotificationBell.tsx`.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] `EmailDigestPanel` tampil di kolom tengah `HomePage` di bawah `TodayTasksPanel` sesuai gaya *Warm Organic Minimalism*.
- [ ] Filter `Semua | Action | Schedule | FYI` dan 4 aksi triage (`Buka`, `+ Jadi Tugas`, `+ Proyek`, `Arsipkan`) bekerja dan memperbarui SQLite serta `ReminderHub`.
- [ ] Saat Outlook tertutup, panel menampilkan cache terakhir dengan indikator lembut tanpa crash.
- [ ] Label `"aktif di M2"` di `ReminderHub` sudah dihapus dan klik baris `Email Aksi` menggulir ke panel digest.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `npm run typecheck && npm run test` berjalan dengan exit code `0`.