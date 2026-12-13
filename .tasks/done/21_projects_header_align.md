---
task_id: T21
title: "Sejajarkan tombol + dengan filter Kerja/Pribadi/Semua dan rapatkan jarak PROYEK AKTIF"
depends_on: []
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/features/projects/ProjectsPanel.tsx"
verification_command: "npm run typecheck && npm run test"
---

## 1. Tujuan Mikro
Menyejajarkan tombol `+` (`Tambah proyek`) pada baris yang sama dengan filter kategori (`Kerja`, `Pribadi`, `Semua`) di `ProjectsPanel.tsx`, serta memperkecil jarak vertikal antara `PROYEK AKTIF` dan baris filter tersebut menjadi sekitar 0.8x dari jarak sebelumnya (`gap-2` -> `gap-1.5`).

## 2. Konteks & Referensi (Read-Only)
- `src/features/projects/ProjectsPanel.tsx` — baris 72–110.

## 3. Instruksi Implementasi Detail
1. Di `src/features/projects/ProjectsPanel.tsx`:
   - Ubah container header dari `className="shrink-0 flex flex-col gap-2"` menjadi `className="shrink-0 flex flex-col gap-1.5"` (6px, ~0.8x dari 8px `gap-2`).
   - Pada `<SectionHeader title="PROYEK AKTIF" />`, hapus prop `right` (jangan taruh tombol `+` di baris judul).
   - Bungkus `role="radiogroup"` dan `<IconButton aria-label="Tambah proyek" ...>` dalam satu baris flex sejajar:
     ```tsx
     <div className="flex items-center justify-between gap-2">
       <div
         role="radiogroup"
         aria-label="Filter kategori proyek"
         onKeyDown={handleFilterKeyDown}
         className="flex flex-wrap gap-1"
       >
         ...
       </div>
       <IconButton aria-label="Tambah proyek" onClick={openCreate} className="shrink-0">
         <Plus size={18} aria-hidden />
       </IconButton>
     </div>
     ```

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] Tombol `+` (`Tambah proyek`) sejajar di baris yang sama dengan opsi `Kerja`, `Pribadi`, `Semua`.
- [ ] Jarak antara judul `PROYEK AKTIF` dan baris filter menggunakan `gap-1.5` (0.8x dari `gap-2`).
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `npm run typecheck && npm run test` berjalan dengan exit code `0`.
