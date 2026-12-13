---
task_id: T18
title: "Komponen Select custom (Radix Popover) & perbaikan sisa placeholder"
depends_on:
  - T17
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/components/ui/Select.tsx"
  - "src/components/ui/TextField.tsx"
  - "src/features/habits/HabitManagerDialog.tsx"
  - "src/features/projects/ProjectDialog.tsx"
  - "src/features/tasks/TaskDialog.tsx"
  - "src/features/review/CloseDayDialog.tsx"
verification_command: "npm run typecheck; npm run test"
---

## 1. Tujuan Mikro
Mengganti seluruh 6 elemen `<select>` native dengan komponen `Select` custom berbasis Radix `Popover` agar konsisten dengan design system Haven dan lolos `lint_native_select`, serta memperbaiki sisa placeholder kontras rendah (`placeholder:text-forest-muted/60`).

## 2. Konteks & Referensi (Read-Only)
- `src/components/ui/Popover.tsx` — wrapper `@radix-ui/react-popover` yang sudah ada.
- Jangan menambahkan paket npm baru.

## 3. Instruksi Implementasi Detail
1. **Buat `src/components/ui/Select.tsx`**:
   - Props:
     ```ts
     export interface SelectOption<T extends string = string> {
       value: T;
       label: string;
     }
     export interface SelectProps<T extends string = string> {
       value: T;
       options: readonly SelectOption<T>[];
       onValueChange: (value: T) => void;
       "aria-label"?: string;
       placeholder?: string;
       disabled?: boolean;
       className?: string;
     }
     ```
   - Gunakan `Popover`, `PopoverTrigger`, `PopoverContent` dari `./Popover` dan ikon `Check`, `ChevronDown` dari `lucide-react`.
   - Trigger berupa `<button type="button">` dengan `role="combobox"`, `aria-expanded={open}`, `aria-haspopup="listbox"`, `aria-label`, tinggi `h-9 w-full`, `rounded-[var(--radius-control)] border border-sand bg-cream px-3 text-sm text-forest flex items-center justify-between gap-2`.
   - `PopoverContent` memakai `align="start"` dan `className="w-[var(--radix-popover-trigger-width)] max-h-60 overflow-y-auto p-1"`.
   - Di dalam `PopoverContent`, render `<div role="listbox" className="flex flex-col">` berisi `<button type="button" role="option" aria-selected={opt.value === value}>` untuk setiap opsi. Saat dipilih, panggil `onValueChange(opt.value)` dan tutup popover (`setOpen(false)`).
   - Opsi terpilih memakai highlight `bg-sage-soft/60 font-medium text-forest` + ikon `<Check size={14} aria-hidden className="shrink-0" />`.
   - Mendukung navigasi keyboard dasar (`ArrowDown`/`ArrowUp` atau `Escape` otomatis oleh Radix Popover). Jangan pakai raw `px` di luar kelas standar Tailwind atau token CSS.
2. **Ganti 6 `<select>` native dengan `Select`**:
   - `src/features/habits/HabitManagerDialog.tsx`: ganti 4 `<select>` (`Target/minggu` dan `Waktu rutinitas` di `HabitEditRow` dan di form `Habit Baru`). Ubah `<label>` pembungkus menjadi `<div className="flex flex-col gap-1">` agar tidak ada button di dalam `<label>`, tetap pertahankan `aria-label` pada `Select`.
   - `src/features/projects/ProjectDialog.tsx`: ganti `<select>` di dalam `SelectField` dengan `Select` dari `../../components/ui/Select` (dan ganti `<label>` di `SelectField` menjadi `<div className="flex flex-col gap-1">`, oper `aria-label={label}` ke `Select`).
   - `src/features/tasks/TaskDialog.tsx`: ganti `<select>` proyek dengan `Select` dari `../../components/ui/Select`, gunakan label `"Tanpa proyek"` untuk opsi `value: ""` (tanpa karakter em-dash `—`), ganti `<label>` pembungkus menjadi `<div className="flex flex-col gap-1">` dan oper `aria-label="Proyek"`.
3. **Perbaiki sisa `placeholder:text-forest-muted/60` menjadi `placeholder:text-forest-muted`**:
   - `src/components/ui/TextField.tsx`
   - `src/features/habits/HabitManagerDialog.tsx`
   - `src/features/projects/ProjectDialog.tsx`
   - `src/features/review/CloseDayDialog.tsx`

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] `src/components/ui/Select.tsx` dibuat tanpa dependensi baru.
- [ ] Tidak ada lagi tag `<select` di seluruh `src/`.
- [ ] Tidak ada lagi `placeholder:text-forest-muted/60` di seluruh `src/`.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `npm run typecheck` dan `npm run test` berjalan dengan exit code `0`.
