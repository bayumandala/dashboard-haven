---
task_id: T30
title: "Bangun tab penuh Projects dengan filter siklus hidup dan daftar tugas anak per proyek"
depends_on: ["T29"]
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/db/repos/projectsRepo.ts"
  - "src/features/projects/useProjects.ts"
  - "src/features/projects/ProjectsPage.tsx"
  - "src/app/tabs.ts"
verification_command: "npm run typecheck && npm run test"
---

## 1. Tujuan Mikro
Mengganti placeholder tab `Projects` dengan halaman manajemen siklus hidup proyek (`Ide`, `Aktif`, `Ditunda`, `Selesai`) beserta tampilan detail daftar tugas anak di tiap proyek dan aksi tambah tugas langsung ke proyek tersebut.

## 2. Konteks & Referensi (Read-Only)
- `src/db/repos/projectsRepo.ts` & `src/lib/projectMath.ts` — perhitungan `totalTasks`, `doneTasks`, `progressPct`, `nextAction`.
- `src/db/repos/tasksRepo.ts` — fungsi `listProjectTasks(projectId)` sudah tersedia.
- `src/features/projects/ProjectCard.tsx` & `ProjectDialog.tsx` — komponen kartu dan dialog edit proyek.
- `src/features/tasks/TaskDialog.tsx` — dialog untuk menambah/mengedit tugas anak proyek.

## 3. Instruksi Implementasi Detail
1. Di `src/db/repos/projectsRepo.ts`, tambahkan `listProjectCardsByLifecycle(lifecycle: LifecycleStatus | "Semua", category: ProjectFilter): Promise<ProjectCardData[]>` yang mengembalikan semua proyek sesuai filter siklus hidup & kategori lengkap dengan kalkulasi progres dan `nextAction`.
2. Di `src/features/projects/useProjects.ts`, tambahkan hook `useProjectsByLifecycle(lifecycle, category)` dan `useProjectTasks(projectId)` (memanggil `listProjectTasks`).
3. Buat `src/features/projects/ProjectsPage.tsx` (default & named export):
   - Header `<h1>` ("Projects") + tombol `+ Proyek Baru` (`ProjectDialog`).
   - Filter bar: tab/pill siklus hidup (`Semua | Aktif | Ide | Ditunda | Selesai`) dan kategori (`Semua | Kerja | Pribadi`).
   - Layout master-detail responsif (2 kolom di `lg:`, bertumpuk di mobile/tablet):
     - Kiri: daftar kartu proyek dengan badge kesehatan (`Aman`/`Berisiko`/`Terhambat`), progress bar/dots, tenggat, dan `blockerNote` jika ada.
     - Kanan: panel detail proyek terpilih menampilkan info lengkap, tombol `Edit Proyek`, tombol `+ Tambah Tugas` (pre-filled `projectId`), serta daftar tugas anak dengan toggle centang (`setTaskDone`) dan aksi `Angkat ke Hari Ini` (`moveToToday`).
4. Di `src/app/tabs.ts`, arahkan `id: "projects"` ke `() => import("../features/projects/ProjectsPage")` dan tandai siap agar label `Segera` hilang.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] Semua siklus hidup proyek (`Ide`, `Aktif`, `Ditunda`, `Selesai`) dapat difilter dan ditampilkan.
- [ ] Memilih proyek menampilkan daftar tugas anak dan memungkinkan centang/tambah tugas langsung.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `npm run typecheck && npm run test` berjalan dengan exit code `0`.