---
task_id: T20
title: "Pindahkan Proyek Aktif ke kolom 3, susun vertikal 1 baris 1 proyek, scroll independen, dan drag-to-swap"
depends_on: []
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/features/home/HomePage.tsx"
  - "src/features/projects/ProjectsPanel.tsx"
  - "src/features/projects/ProjectCard.tsx"
  - "src/features/projects/useProjects.ts"
  - "src/db/repos/projectsRepo.ts"
  - "src/lib/projectMath.ts"
  - "src/lib/projectMath.test.ts"
verification_command: "npm run typecheck && npm run test"
---

## 1. Tujuan Mikro
Memindahkan `ProjectsPanel` ke kolom ketiga (`extra` di `HomeGrid`) tepat di bawah `QuotaCard` dengan `QuotaCard` tetap diam di tempat dan hanya daftar proyek yang dapat di-scroll saat ruang tidak cukup. Card proyek disusun vertikal 1 baris 1 proyek dan mendukung drag-and-drop untuk menukar posisi urutan proyek secara persisten di SQLite.

## 2. Konteks & Referensi (Read-Only)
- `src/components/layout/HomeGrid.tsx` — struktur 4 kolom (`left`, `center`, `extra`, `right`).
- `src/styles/index.css` — `.home-grid` dan `.home-side` di breakpoint `lg` (`min-width: 1024px`). Perhatikan pola kolom `left` di `HomePage.tsx` (`lg:h-full lg:min-h-0`, elemen atas `shrink-0`, area scroll `min-h-0 overflow-y-auto`).
- `src/features/quota/QuotaCard.tsx` — komponen Kuota Antigravity di kolom `extra`.

## 3. Instruksi Implementasi Detail
1. **`src/features/home/HomePage.tsx`**:
   - Hapus `<ProjectsPanel today={today} />` dari slot `center`.
   - Pada slot `extra`, gunakan wrapper `<div className="flex flex-col gap-4 lg:h-full lg:min-h-0">`.
   - Bungkus `<QuotaCard />` dengan `<div className="shrink-0"><QuotaCard /></div>` agar Kuota Antigravity tetap di tempatnya dan tidak ikut ter-scroll.
   - Tempatkan `<ProjectsPanel today={today} />` di bawahnya di dalam slot `extra`.

2. **`src/lib/projectMath.ts` & `src/lib/projectMath.test.ts`**:
   - Tambahkan pure helper `swapProjectIds(ids: readonly string[], fromId: string, toId: string): string[]` yang mengembalikan array baru dengan posisi `fromId` dan `toId` ditukar (atau array identik jika `fromId === toId` atau salah satu tidak ditemukan).
   - Tambahkan unit test di `src/lib/projectMath.test.ts` untuk `swapProjectIds` (swap dua item, same id, id tidak ditemukan).

3. **`src/db/repos/projectsRepo.ts` & `src/features/projects/useProjects.ts`**:
   - Pada `listActiveProjectCards` di `projectsRepo.ts`, ubah `ORDER BY` menjadi `ORDER BY p.sort_order, (p.deadline IS NULL), p.deadline, p.name` agar urutan drag-and-drop (`sort_order`) menjadi prioritas utama.
   - Tambahkan fungsi `reorderProjects(orderedIds: ID[]): Promise<void>` di `projectsRepo.ts` yang memperbarui `sort_order` (1-based: `index + 1`) dan `updated_at` untuk setiap proyek dalam `orderedIds` (gunakan `db.execute` untuk tiap item atau loop `for` yang aman dengan `@tauri-apps/plugin-sql`).
   - Tambahkan hook `useReorderProjects()` di `useProjects.ts` menggunakan `useMutation` yang memanggil `reorderProjects(orderedIds)` dan memanggil `invalidate.projects()` pada `onSuccess`.

4. **`src/features/projects/ProjectsPanel.tsx` & `src/features/projects/ProjectCard.tsx`**:
   - Tata letak `ProjectsPanel`:
     - `<section className="flex flex-col gap-3 lg:min-h-0 lg:flex-1">` agar panel proyek mengisi sisa tinggi kolom 3 di desktop (`lg`) tanpa mendorong `QuotaCard` keluar layar.
     - Header (`PROYEK AKTIF`, tombol filter `Kerja`/`Pribadi`/`Semua`, tombol `+`) dibuat `shrink-0` dan rapi di kolom sempit (~20% lebar layar): letakkan `SectionHeader` (`title="PROYEK AKTIF"`, `right={<IconButton aria-label="Tambah proyek" ...>}`) di baris atas dan `role="radiogroup"` filter tepat di bawahnya (atau `flex-wrap`) sehingga tidak meluap secara horizontal.
     - Daftar card proyek: ganti `grid grid-cols-1 sm:grid-cols-2 gap-3` menjadi susunan vertikal 1 baris 1 proyek (`flex flex-col gap-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto pr-0.5`), dan pastikan tiap item tidak menyusut (`shrink-0`).
   - Drag-and-drop tukar posisi (`draggable`):
     - Di `ProjectsPanel.tsx`, simpan state `draggingId: ID | null` dan `dragOverId: ID | null`.
     - Pada wrapper atau `ProjectCard`, aktifkan `draggable` (`onDragStart`, `onDragOver` dengan `e.preventDefault()`, `onDragLeave`, `onDrop`, `onDragEnd`).
     - Saat `onDrop` pada `targetId` (jika `draggingId && draggingId !== targetId`), hitung `nextIds = swapProjectIds(data.map((p) => p.id), draggingId, targetId)` dan panggil `reorderProjects.mutate(nextIds)` (boleh sertakan optimistic update di cache atau langsung mutate + invalidate).
     - Berikan umpan balik visual yang jelas saat drag/hover target (misalnya `opacity-60` pada card yang sedang di-drag dan `ring-2 ring-sage/70` pada card target drop).
     - Di `ProjectCard.tsx`, tambahkan ikon pegangan drag (`GripVertical` dari `lucide-react`, `aria-hidden`) di sebelah kiri judul atau di header card dan cursor `cursor-grab active:cursor-grabbing` agar pengguna tahu card bisa di-drag, tanpa mengganggu klik tombol edit proyek.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] `ProjectsPanel` berada di kolom ketiga (`extra`) di bawah `QuotaCard` pada `HomePage.tsx`.
- [ ] `QuotaCard` tetap diam (`shrink-0`) dan hanya daftar proyek di `ProjectsPanel` yang memiliki scroll (`lg:min-h-0 lg:flex-1 lg:overflow-y-auto`) jika ruang tidak cukup.
- [ ] Card proyek tersusun vertikal kebawah, 1 baris 1 proyek.
- [ ] Urutan proyek dapat di-drag untuk menukar posisi dan tersimpan ke SQLite (`sort_order`), serta `listActiveProjectCards` mengurutkan berdasarkan `p.sort_order` terlebih dahulu.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `npm run typecheck && npm run test` berjalan dengan exit code `0`.
