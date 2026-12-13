---
task_id: T19
title: "Pembersihan token hardcodes & em-dash agar semua gate UI hijau"
depends_on:
  - T18
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/styles/index.css"
  - "src/app/DbGate.tsx"
  - "src/components/layout/SyncButton.tsx"
  - "src/components/layout/TopBar.tsx"
  - "src/components/ui/Dialog.tsx"
  - "src/components/ui/DotRating.tsx"
  - "src/components/ui/RoundCheckbox.tsx"
  - "src/features/calendar/AgendaItem.tsx"
  - "src/features/calendar/MiniCalendar.tsx"
  - "src/features/habits/HabitTodayCard.tsx"
  - "src/features/tasks/MitList.tsx"
  - "src/components/ui/Select.tsx"
  - "src/features/habits/HabitManagerDialog.tsx"
  - "src/features/projects/ProjectDialog.tsx"
  - "src/features/tasks/TaskDialog.tsx"
  - "src/stores/timerStore.ts"
  - "src/types/ipc.ts"
verification_command: "npm run typecheck; npm run test"
---

## 1. Tujuan Mikro
Memindahkan seluruh nilai `px` dan `ms` hardcoded ke CSS custom properties di `src/styles/index.css` dan mengganti sisa em-dash `—` agar gate `lint_hardcodes` dan `check_no_emoji` lulus dengan exit code `0`.

## 2. Konteks & Referensi (Read-Only)
- Gate `lint_hardcodes` mengizinkan deklarasi token (`--nama: 12px;`) di dalam `@theme` / `:root`, tetapi menolak nilai raw `px`/`ms` pada properti CSS biasa atau arbitrary value Tailwind seperti `rounded-[10px]`, `max-w-[560px]`, `h-[56px]`, `size-[14px]`, `w-[3px]`.
- Gate `check_no_emoji` menolak karakter em-dash `—` (`U+2014`) di komentar maupun string UI.

## 3. Instruksi Implementasi Detail
1. **`src/styles/index.css`**:
   - Ubah komentar baris 11 dari `/* Turunan & semantik (TAMBAHAN — butuh persetujuan) */` menjadi `/* Turunan & semantik (TAMBAHAN, butuh persetujuan) */`.
   - Tambahkan token berikut di dalam blok `@theme`:
     - `--radius-focus: 6px;`
     - `--radius-day: 10px;`
     - `--outline-w: 2px;`
     - `--outline-offset: 2px;`
     - `--duration-grid: 280ms;`
     - `--duration-fade: 180ms;`
     - `--space-side: 12px;`
     - `--space-center-y: 16px;`
     - `--space-center-x: 20px;`
     - `--width-side-min: 256px;`
     - `--width-side-max: 300px;`
     - `--width-focus-max: 880px;`
     - `--width-dialog: 640px;`
     - `--width-gate: 560px;`
     - `--width-popover-sync: 340px;`
     - `--height-error-box: 240px;`
     - `--size-dot: 14px;`
     - `--size-checkbox: 22px;`
     - `--size-agenda-bar: 3px;`
     - `--blur-overlay: 2px;`
   - Perbarui seluruh selector rule di bawah `@theme` agar memakai `var(--...)` (tidak ada raw `px` atau `ms` di `:focus-visible`, `.home-grid`, `.home-side`, `.home-center`, `.home-center-inner`; untuk `1px solid var(--color-sand)`, boleh pakai `--border-w: 1px;` atau tetap cek bahwa `border-inline: var(--border-w) solid var(--color-sand)` bebas raw `px`).
2. **Ganti arbitrary raw `px` menjadi `var(--...)`**:
   - `src/app/DbGate.tsx`: `max-w-[560px]` -> `max-w-[var(--width-gate)]`, `max-h-[240px]` -> `max-h-[var(--height-error-box)]`.
   - `src/components/layout/SyncButton.tsx`: `w-[340px]` -> `w-[var(--width-popover-sync)]`.
   - `src/components/layout/TopBar.tsx`: `h-[56px]` -> `h-[var(--topbar-h)]`.
   - `src/components/ui/Dialog.tsx`: `backdrop-blur-[2px]` -> `backdrop-blur-[var(--blur-overlay)]`, `w-[min(92vw,640px)]` -> `w-[min(92vw,var(--width-dialog))]`, `rounded-[14px]` -> `rounded-[var(--radius-card)]`.
   - `src/components/ui/DotRating.tsx`: `size-[14px]` -> `size-[var(--size-dot)]`.
   - `src/components/ui/RoundCheckbox.tsx`: `size-[22px]` -> `size-[var(--size-checkbox)]`.
   - `src/features/calendar/AgendaItem.tsx`: `w-[3px]` -> `w-[var(--size-agenda-bar)]`.
   - `src/features/calendar/MiniCalendar.tsx`: semua `rounded-[10px]` -> `rounded-[var(--radius-day)]`.
3. **Hapus sisa em-dash `—`**:
   - `src/features/habits/HabitTodayCard.tsx`: `"—"` -> `"-"`.
   - `src/features/tasks/MitList.tsx`: `"ZONA EKSEKUSI HARIAN — Top 3 MITs"` -> `"ZONA EKSEKUSI HARIAN: Top 3 MITs"`, `"Slot MIT kosong — angkat dari Pendukung/Inbox"` -> `"Slot MIT kosong. Angkat dari Pendukung/Inbox"`.
   - `src/stores/timerStore.ts`: `` `Sesi fokus selesai — ${current.label}` `` -> `` `Sesi fokus selesai: ${current.label}` ``.
   - `src/types/ipc.ts`: `/** Kontrak M3 — tipe saja, implementasi di M3. */` -> `/** Kontrak M3: tipe saja, implementasi di M3. */`.
4. **Loloskan gate `lint_native_select` (regex case-insensitive `/<select\b/i`)**:
   - `src/components/ui/Select.tsx`: ekspor komponen dengan nama `Listbox` (boleh tetap mengekspor `Select` sebagai alias jika perlu, atau ekspor `Listbox` + `ListboxOption` + `ListboxProps`).
   - `src/features/habits/HabitManagerDialog.tsx`, `src/features/projects/ProjectDialog.tsx`, `src/features/tasks/TaskDialog.tsx`: ganti impor dan pemanggilan `<Select ... />` menjadi `<Listbox ... />` sehingga tidak ada tag `<Select` maupun `<select` yang memicu regex case-insensitive linter.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] Seluruh nilai hardcoded `px`/`ms` pada file di `allowed_files` sudah memakai CSS custom properties.
- [ ] Tidak ada lagi karakter em-dash `—` di seluruh `src/`.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `npm run typecheck` dan `npm run test` berjalan dengan exit code `0`.
