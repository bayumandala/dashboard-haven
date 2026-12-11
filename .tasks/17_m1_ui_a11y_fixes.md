---
task_id: T17
title: "Perbaikan bug UI & aksesibilitas hasil audit M1"
depends_on:
  - T16
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/features/home/HomePage.tsx"
  - "src/features/calendar/AgendaList.tsx"
  - "src/features/calendar/AgendaItem.tsx"
  - "src/features/projects/ProjectsPanel.tsx"
  - "src/features/tasks/TaskRow.tsx"
  - "src/features/settings/TimerSection.tsx"
verification_command: "npm run typecheck; npm run test"
---

## 1. Tujuan Mikro
Menyelesaikan temuan bug UI dan aksesibilitas hasil audit M1: menghapus ikon `+` ganda pada tombol, memigrasikan menu aksi `TaskRow` ke Radix Popover, menambah akses keyboard pada `AgendaItem`, menambah heading `<h1>` tersembunyi di Home, dan menghapus warna hex hardcoded di `TimerSection`.

## 2. Konteks & Referensi (Read-Only)
- `src/components/ui/Popover.tsx` — wrapper Radix Popover (`Popover`, `PopoverTrigger`, `PopoverContent`) yang sudah tersedia di proyek.

## 3. Instruksi Implementasi Detail
1. **Hapus karakter `+ ` ganda di tombol yang sudah memiliki ikon `<Plus />`**:
   - `src/features/home/HomePage.tsx`: ubah `+ Tambah Event` menjadi `Tambah Event`, dan tambahkan `<h1 className="sr-only">Beranda Haven</h1>` di dalam `HomePage` (sebagai child pertama di dalam `center` atau pembungkus yang tidak merusak grid).
   - `src/features/calendar/AgendaList.tsx`: ubah `+ Tambah Event` menjadi `Tambah Event`.
   - `src/features/projects/ProjectsPanel.tsx`: ubah kedua kemunculan `+ Proyek` (di header dan di `EmptyState`) menjadi `Proyek`.
2. **`src/features/tasks/TaskRow.tsx`**:
   - Ganti dropdown `useState` + `absolute` pada tombol `MoreHorizontal` dengan `Popover`, `PopoverTrigger`, dan `PopoverContent` dari `../../components/ui/Popover`.
   - Tetap gunakan `open={menuOpen}` dan `onOpenChange={setMenuOpen}` agar klik luar dan tombol `Escape` menutup menu otomatis serta tidak terpotong container overflow.
   - Beri `PopoverContent` class `w-36 p-1` dan `align="end"`. Pertahankan semua tombol menu (`Edit`, `↓ Pendukung`/`↑ MIT`, `Hapus`) beserta `role="menu"` / `role="menuitem"` dan aksi mutasinya.
3. **`src/features/calendar/AgendaItem.tsx`**:
   - Untuk event lokal (`isLocal`), tambahkan `role="button"`, `tabIndex={0}`, dan `onKeyDown` yang memicu `onEdit?.(event)` saat menekan `Enter` atau `Space` (`e.preventDefault()`). Pastikan tombol `Buka link rapat` di dalamnya tidak ikut memicu `onKeyDown` milik parent (cek `e.target === e.currentTarget` atau `e.stopPropagation()` pada button anak).
4. **`src/features/settings/TimerSection.tsx`**:
   - Ganti `accent-[#8fb28b]` pada checkbox dengan `accent-sage`.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] Tidak ada lagi tombol dengan ikon `<Plus />` yang juga menulis `+ ` di labelnya pada `HomePage.tsx`, `AgendaList.tsx`, dan `ProjectsPanel.tsx`.
- [ ] `TaskRow` memakai `Popover` dari `src/components/ui/Popover.tsx` untuk menu aksi.
- [ ] `AgendaItem` lokal dapat difokuskan via `Tab` dan dibuka dengan `Enter`/`Space`.
- [ ] `TimerSection.tsx` memakai `accent-sage` tanpa hex hardcoded.
- [ ] `HomePage.tsx` memiliki `<h1 className="sr-only">Beranda Haven</h1>`.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `npm run typecheck` dan `npm run test` berjalan dengan exit code `0`.
