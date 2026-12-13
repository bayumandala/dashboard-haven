---
task_id: T16
title: "Perbaikan kontras WCAG AA & layout panel samping 20% (clamp)"
depends_on: []
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/styles/index.css"
  - "src/components/ui/Card.tsx"
  - "src/components/ui/DotRating.tsx"
  - "src/features/home/HomePage.tsx"
  - "src/features/calendar/MiniCalendar.tsx"
  - "src/features/calendar/AgendaItem.tsx"
  - "src/features/notes/TodayNoteCard.tsx"
  - "src/features/reminders/ReminderHub.tsx"
  - "src/features/habits/HabitTodayCard.tsx"
  - "src/features/habits/HabitRow.tsx"
  - "src/features/review/EveningCalibrationCard.tsx"
  - "src/features/projects/ProjectCard.tsx"
  - "src/features/tasks/QuickCaptureBar.tsx"
verification_command: "npm run typecheck; npm run test"
---

## 1. Tujuan Mikro
Memperbaiki kontras warna teks agar lulus WCAG AA (>= 4.5:1) dan mengubah proporsi panel samping Home menjadi ~20% (`clamp(256px, 20%, 300px)`) disertai kompaksi komponen sidebar agar tidak overflow pada lebar 1200px–1440px.

## 2. Konteks & Referensi (Read-Only)
- `src/lib/cn.ts` — `cn` hanya memakai `clsx` (bukan `tailwind-merge`), sehingga override padding di `Card` harus lewat prop `compact?: boolean`, bukan sekadar menambahkan `p-3` di `className`.
- `src-tauri/tauri.conf.json` — lebar jendela `minWidth: 1200`, default `1440`.

## 3. Instruksi Implementasi Detail
1. **`src/styles/index.css`**:
   - Ubah `--color-forest-muted` dari `68%` menjadi `color-mix(in srgb, #2C362E 78%, #f7f2e8)` (kontras 5.88:1 di `cream`, 4.81:1 di `sand`).
   - Tambahkan token `--color-warn-text: #7d5616;` (kontras 5.85:1 di `cream`) sambil tetap mempertahankan `--color-warn: #c79a4e` untuk dot/aksen non-teks.
   - Ubah `--color-danger` dari `#b4644c` menjadi `#923e28` (kontras 6.40:1 di `cream`, 5.11:1 di `danger-soft`).
   - Ubah `.home-grid` `grid-template-columns` dari `minmax(0,24fr) minmax(0,52fr) minmax(0,24fr)` menjadi `clamp(256px, 20%, 300px) minmax(0, 1fr) clamp(256px, 20%, 300px)`.
   - Ubah `.home-side` padding dari `16px` menjadi `12px`.
2. **`src/components/ui/Card.tsx`**:
   - Tambahkan prop opsional `compact?: boolean`. Gunakan `compact ? "p-3" : "p-4"` (jangan gabungkan keduanya di `cn`).
3. **Pakai `compact` pada kartu sidebar**:
   - `src/features/home/HomePage.tsx`: tambahkan `compact` pada dua `<Card>` di kolom `left`.
   - `src/features/notes/TodayNoteCard.tsx`: ubah `p-4` pada `<section>` menjadi `p-3`.
   - `src/features/reminders/ReminderHub.tsx`: gunakan `<Card compact>`, dan ubah `valueClassName` proyek berisiko dari `text-warn` menjadi `text-warn-text`.
   - `src/features/habits/HabitTodayCard.tsx`: gunakan `<Card compact>`.
   - `src/features/review/EveningCalibrationCard.tsx`: gunakan `<Card compact>`, dan ubah `placeholder:text-forest-muted/60` menjadi `placeholder:text-forest-muted`.
4. **Kompaksi komponen sidebar agar muat di 256px–300px**:
   - `src/features/calendar/MiniCalendar.tsx`:
     - Ubah grid weekday dan grid tanggal dari `gap-1` menjadi `gap-0.5`.
     - Ubah tombol tanggal dari `min-h-8 min-w-8 ... px-1 py-1` menjadi `flex aspect-square max-h-8 w-full min-w-0 flex-col items-center justify-center gap-0.5 text-xs` agar 7 kolom selalu muat 100% tanpa overflow.
     - Ubah warna tanggal luar bulan dari `text-forest-muted/50` menjadi `text-forest-muted/75` agar lebih terbaca.
   - `src/features/calendar/AgendaItem.tsx`:
     - Ubah lebar kolom jam dari `w-12` menjadi `w-10 text-xs`.
     - Tambahkan `line-clamp-2` pada `<p>` judul event.
   - `src/components/ui/DotRating.tsx`:
     - Ubah layout agar aman di lebar ~206px: tumpuk menjadi 2 baris (`flex flex-col gap-1`): baris atas berisi label dan `({value ?? 0}/5)` dengan `justify-between`, baris bawah berisi `role="radiogroup"` dengan 5 tombol `h-7 w-7` (28px, tetap lolos WCAG 2.5.8 >= 24px). Pertahankan semua atribut ARIA, ref, dan handler `ArrowLeft`/`ArrowRight`.
   - `src/features/habits/HabitRow.tsx`:
     - Ubah lebar `<input type="number">` dari `w-24` menjadi `w-16`.
5. **Perbaikan warna teks `warn` & placeholder di panel tengah**:
   - `src/features/projects/ProjectCard.tsx`: ubah `DEADLINE_TONE.warn` dari `"text-warn"` menjadi `"text-warn-text"`.
   - `src/features/tasks/QuickCaptureBar.tsx`: ubah `placeholder:text-forest-muted/60` menjadi `placeholder:text-forest-muted`.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] `index.css` memakai `clamp(256px, 20%, 300px) minmax(0, 1fr) clamp(256px, 20%, 300px)` dan token kontras baru (`78%`, `--color-warn-text: #7d5616`, `--color-danger: #923e28`).
- [ ] `Card` mendukung prop `compact?: boolean` dan semua kartu sidebar memakainya (`p-3`).
- [ ] `MiniCalendar`, `AgendaItem`, `DotRating`, dan `HabitRow` terkompaksi sesuai instruksi tanpa merusak atribut ARIA/keyboard.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `npm run typecheck` dan `npm run test` berjalan dengan exit code `0`.
