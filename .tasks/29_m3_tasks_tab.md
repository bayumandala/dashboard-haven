---
task_id: T29
title: "Bangun tab penuh Tasks dengan Inbox triage, filter, pencarian, dan daftar tugas lengkap"
depends_on: []
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/db/repos/tasksRepo.ts"
  - "src/features/tasks/useTasks.ts"
  - "src/features/tasks/TasksPage.tsx"
  - "src/app/tabs.ts"
  - "src/components/layout/TabNav.tsx"
verification_command: "npm run typecheck && npm run test"
---

## 1. Tujuan Mikro
Mengganti placeholder tab `Tasks` dengan halaman manajemen tugas penuh yang mendukung triage Inbox, pencarian judul, filter (status selesai, prioritas, proyek), serta aksi ubah/hapus tugas memakai dialog yang sudah ada.

## 2. Konteks & Referensi (Read-Only)
- `src/db/repos/tasksRepo.ts` — pola query SQLite (`listTodayRows`, `updateTask`, `softDeleteTask`).
- `src/features/tasks/TaskRow.tsx` dan `TaskDialog.tsx` — komponen baris dan modal edit tugas yang sudah ada.
- `src/components/ui/` — gunakan `Card`, `SectionHeader`, `Button`, `TextField`, `Select`, `Badge`, `EmptyState`.
- `DESIGN.md` & `src/styles/index.css` — wajib patuhi token warna Warm Organic Minimalism (`cream`, `sand`, `forest`, `sage-strong`).

## 3. Instruksi Implementasi Detail
1. Di `src/db/repos/tasksRepo.ts`, tambahkan fungsi `listAllTasks(filters?: { status?: "all" | "open" | "done"; priority?: TaskPriority | "ALL"; projectId?: ID | "ALL" | "NONE"; search?: string }): Promise<TaskWithProject[]>` yang melakukan `LEFT JOIN projects` untuk mengambil `projectName` dan `projectCategory`, mengecualikan `deleted_at IS NOT NULL`, dan mengurutkan berdasarkan `is_done ASC, due_date IS NULL ASC, due_date ASC, updated_at DESC`.
2. Di `src/features/tasks/useTasks.ts`, tambahkan hook `useAllTasks(filters)` memakai TanStack Query dengan key `["tasks", "all", filters]`.
3. Buat `src/features/tasks/TasksPage.tsx` (default & named export) dengan struktur:
   - Header halaman `<h1>` ("Tasks") + tombol `+ Tugas Baru` (membuka `TaskDialog`).
   - Bagian **Inbox Triage** (hanya muncul jika ada tugas `priority === "Inbox"` & `!isDone`) dengan tombol cepat: `Jadikan MIT`, `Jadwalkan Hari Ini`, dan `Edit`.
   - Bilah filter responsif: input pencarian (`TextField`), filter status (`Belum Selesai | Selesai | Semua`), filter prioritas (`Semua | MIT | Reguler | Inbox`), dan filter proyek (`listProjectsForSelect`).
   - Daftar/tabel tugas yang menampilkan status centang, judul, badge prioritas/importance, proyek, tenggat, estimasi/aktual menit, serta tombol edit & hapus.
4. Di `src/app/tabs.ts`, arahkan `id: "tasks"` ke `() => import("../features/tasks/TasksPage")` dan perbarui penanda kesiapan tab (mis. `ready: true` atau `milestone: "M1"`) agar di `TabNav.tsx` label `Segera` hilang khusus untuk tab yang sudah jadi.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] Tab `Tasks` menampilkan halaman penuh (bukan `PlaceholderTab`) dan label `Segera` hilang dari tab `Tasks`.
- [ ] Inbox triage, pencarian teks, dan kombinasi filter status/prioritas/proyek bekerja real-time terhadap SQLite.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `npm run typecheck && npm run test` berjalan dengan exit code `0`.