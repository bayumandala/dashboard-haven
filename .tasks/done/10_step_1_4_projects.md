---
task_id: T10
title: "Step 1.4 — Panel Tengah Bawah: Kartu Proyek Aktif"
depends_on:
  - T09
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/lib/projectMath.ts"
  - "src/lib/projectMath.test.ts"
  - "src/components/ui/ProgressDots.tsx"
  - "src/db/repos/projectsRepo.ts"
  - "src/db/repos/tasksRepo.ts"
  - "src/features/projects/useProjects.ts"
  - "src/features/projects/ProjectsPanel.tsx"
  - "src/features/projects/ProjectCard.tsx"
  - "src/features/projects/ProjectDialog.tsx"
  - "src/features/tasks/TaskDialog.tsx"
  - "src/features/home/HomePage.tsx"
verification_command: "npm run typecheck && npm run test"
---

## 1. Tujuan Mikro
Menambahkan panel Proyek Aktif di kolom tengah bawah dengan grid 2 kolom, filter kategori (`Kerja | Pribadi | Semua`), lencana kesehatan (`Aman`/`Berisiko`/`Terhambat`), progres 10 titik otomatis dari tugas proyek, tombol angkat Next Action 1-klik ke hari ini, `ProjectDialog` (CRUD + daftar/tambah tugas proyek), serta pilihan Proyek di `TaskDialog`.

## 2. Konteks & Referensi (Read-Only)
- `plan_m0_m1.md` (§3.2, §5.1, §5.5, §6 Step 1.4) — Rumus `projectMath`, 2 query agregat & next-action di `projectsRepo`, UI `ProjectCard`/`ProjectDialog`, dan slot komentar `EmailDigestPanel` (M2).
- `src/db/repos/tasksRepo.ts`, `src/features/tasks/TaskDialog.tsx`, `src/features/home/HomePage.tsx` — File yang dimodifikasi.

## 3. Instruksi Implementasi Detail
1. **Logika murni + unit test (`src/lib/projectMath.ts` + `projectMath.test.ts`):**
   - `progressPct(done: number, total: number): number` (`total === 0 ? 0 : Math.round((done / total) * 100)`).
   - `deadlineLabel(deadline: LocalDate | null, today: LocalDate): { text: string; tone: 'muted' | 'warn' | 'danger' } | null` (`D-{n}` muted bila `n > 7`, `D-{n}` warn bila `1 <= n <= 7`, `Hari ini` warn bila `n === 0`, `Lewat {n} hari` danger bila `n < 0`, `null` bila tanpa deadline).
   - Tulis seluruh unit test sesuai Step 1.4 (`today = '2026-12-09'`).
2. **Komponen `src/components/ui/ProgressDots.tsx`:**
   - Render 10 titik indikator (`bg-sage` terisi proporsional `Math.round(value / 10)`, `bg-sand` kosong) dengan atribut aksesibel `role="progressbar"` + `aria-valuenow`.
3. **Repo (`src/db/repos/projectsRepo.ts` & `tasksRepo.ts`):**
   - `projectsRepo.ts`:
     - `listActiveProjectCards(filter: 'Kerja' | 'Pribadi' | 'Semua'): Promise<ProjectCardData[]>` memakai 2 query SQL (agregat `total_tasks`/`done_tasks` dan `ROW_NUMBER()` next-action memakai `json_each($1)` sesuai Step 1.4; lewati query ke-2 bila hasil query ke-1 kosong).
     - `createProject(i: ProjectInput)`, `updateProject(id, patch)` (whitelist `name`, `category`, `lifecycle_status`, `health_status`, `blocker_note`, `deadline`), `softDeleteProject(id)`, dan `listProjectsForSelect()` (`lifecycle_status <> 'Selesai'`).
   - `tasksRepo.ts`: tambahkan `listProjectTasks(projectId)` (belum selesai dulu, lalu `due_date IS NULL`, `due_date`, `sort_order`).
4. **Hooks & Komponen Proyek (`src/features/projects/`):**
   - `useProjects.ts`: `useProjectCards(filter)`, `useProjectTasks(projectId)`, `useProjectsForSelect()`, dan mutasi CRUD yang memanggil `invalidate.projects()`.
   - `ProjectsPanel.tsx`: header `"PROYEK AKTIF"`, segmented filter `Kerja | Pribadi | Semua` (`role="radiogroup"`, default `'Semua'`), tombol `+ Proyek` (`variant="primary"`), grid `grid-cols-2 gap-3`, dan `EmptyState` `"Belum ada proyek aktif"`.
   - `ProjectCard.tsx`: klik area judul membuka `ProjectDialog` mode edit; baris 1 nama + `Badge` kategori; baris 2 `ProgressDots` + `{pct}%` + `Badge` health (`Aman` `bg-sage-soft` / `Berisiko` `bg-warn-soft` / `Terhambat` `bg-danger-soft` + titik warna) + `deadlineLabel`; baris 3 opsional `blockerNote` (italic muted, hanya bila `healthStatus !== 'Aman'`); divider sand + baris Next Action dengan tombol `ArrowUpToLine` (`moveToToday`) atau `Check` `"Hari ini"` (disabled) bila `dueDate === today`, atau link `"+ Tambah langkah"` bila kosong.
   - `ProjectDialog.tsx`: form Nama*, Kategori, Siklus (`Ide`/`Aktif`/`Ditunda`/`Selesai`), Kesehatan, Catatan kendala (maks 140), Deadline; seksi "Tugas Proyek" (daftar ringkas checkbox + input inline `"Tambah tugas proyek…"` → `createTask({ title, projectId, priority: 'Reguler', dueDate: null })`); serta hapus proyek dengan konfirmasi dua klik (`"Hapus"` → `"Yakin? Klik lagi"`).
5. **Integrasi `TaskDialog.tsx` & `HomePage.tsx`:**
   - `TaskDialog.tsx`: tambahkan field select Proyek (`listProjectsForSelect`, opsi `"— Tanpa proyek —"`).
   - `HomePage.tsx`: pasang `ProjectsPanel` di kolom tengah bawah, dan beri komentar placeholder `/* Slot M2.2: EmailDigestPanel */` di antara `TodayTasksPanel` dan `ProjectsPanel`.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] Seluruh unit test di `src/lib/projectMath.test.ts` lulus.
- [ ] `projectsRepo` menghitung progres otomatis dan next-action per proyek menggunakan bound parameter SQL.
- [ ] `TaskDialog` mendukung assignment proyek dan `HomePage` menyertakan komentar slot `EmailDigestPanel` (M2).
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `verification_command` berjalan dengan exit code `0`.

### Catatan Verifikasi Manual (Setelah Worker Selesai — Jangan Dijalankan Worker)
- Jalankan `npm run tauri dev`: buat 2 proyek (Kerja & Pribadi Berisiko dengan kendala), uji filter kategori, tambah 10 tugas & centang 7 di dialog proyek untuk cek 7 titik sage + `70%`, uji tombol angkat Next Action ke Tugas Pendukung Hari Ini, ubah siklus ke `Ditunda` (hilang dari Home), dan kaitkan tugas MIT ke proyek via `TaskDialog`.
