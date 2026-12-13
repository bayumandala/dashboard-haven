---
task_id: T41
title: "P1 UI & Accessibility Fixes (TopBar, TimerPill, reduced-motion, touch targets, ReminderHub)"
depends_on:
  - T40
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/components/layout/TopBar.tsx"
  - "src/features/timer/TimerPill.tsx"
  - "src/styles/index.css"
  - "src/features/quota/QuotaCard.tsx"
  - "src/features/home/HomePage.tsx"
  - "src/features/reminders/ReminderHub.tsx"
verification_command: "npm run typecheck && npm test"
---

## 1. Tujuan Mikro
Menyelesaikan perbaikan UI & aksesibilitas kategori P1: isolasi jam 1-detik dan grid 3-kolom di `TopBar`, token warna & kontras >= 4.5:1 + navigasi keyboard tablist + interval 1000ms di `TimerPill`, pembersihan wildcard `prefers-reduced-motion` di `index.css`, pembesaran touch target di `QuotaCard` & `HomePage`, serta `min-h-[156px]` di `ReminderHub`.

## 2. Konteks & Referensi (Read-Only)
- `src/components/layout/TopBar.tsx` — state `now` 1-detik di root `TopBar`, `aria-label="Settings"`, dan wrapper `TabNav` memakai `lg:absolute`.
- `src/features/timer/TimerPill.tsx` — warna hex hard-coded di `MODE_THEME`, interval `250`, dan `role="tablist"` tanpa roving `tabIndex` / `ArrowLeft` / `ArrowRight`.
- `src/styles/index.css` — wildcard `*, *::before, *::after { animation-duration: 0.01ms !important; ... }` di baris 447-451 dalam `@media (prefers-reduced-motion: reduce)`.
- `src/features/quota/QuotaCard.tsx` — tombol refresh kuota `h-5 w-5`.
- `src/features/home/HomePage.tsx` — tombol tambah agenda `h-5 w-5`.
- `src/features/reminders/ReminderHub.tsx` — `Card compact className="h-[156px] shrink-0"`.

## 3. Instruksi Implementasi Detail
1. **`src/components/layout/TopBar.tsx`**:
   - Ekstrak jam 1-detik (state `now`, `useEffect` interval 1000ms, dan `div` tanggal/jam) ke komponen internal `<TopBarClock />` agar `TopBar` tidak re-render setiap detik.
   - Ubah `aria-label="Settings"` menjadi `aria-label="Pengaturan"`.
   - Ganti layout `header` pada `lg:` dari `flex` + `lg:absolute` pada `TabNav` menjadi CSS grid 3-kolom (`lg:grid lg:grid-cols-[1fr_auto_1fr]`) sehingga logo (`lg:justify-self-start`), `TabNav` (`lg:justify-self-center`), dan aksi kanan (`lg:justify-self-end`) tidak overlap di lebar 1024–1280px. Pertahankan tampilan flex pada `< lg`.
2. **`src/styles/index.css`**:
   - Di blok `@theme`, tambahkan token warna untuk mode TimerPill:
     - `--color-timer-pomodoro-text: #e59883;`
     - `--color-timer-pomodoro: #9c432d;` (terakota lebih gelap; kontras dengan `--color-cream` ~5.8:1 >= 4.5:1)
     - `--color-timer-short-text: #9bc0d9;`
     - `--color-timer-short: #78a6cf;` (biru lembut lebih terang; kontras dengan `--color-forest` ~4.8:1 >= 4.5:1)
   - Di `@media (prefers-reduced-motion: reduce)`: hapus aturan wildcard `*, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; }`. Pastikan aturan spesifik di bawahnya tetap menonaktifkan/melembutkan gerak pada kelas animasi/transisi dekoratif (`.drift-*`, `.progress-fill`, `.today-pop`, `.reminder-reveal`, `.email-row-in`, `.task-row-in`, `.month-wave-*`, `.month-title-*`, `.hijri-*`, `.cal-today-*`, `.pressable`, `.collapsible-toggle`, `.expand-grid`, `.grow-down`, `.badge-enter`, `.badge-exit`, `[data-slot="dialog-content"]`, `[data-slot="popover-content"]`, `[data-slot="tooltip-content"]`).
3. **`src/features/timer/TimerPill.tsx`**:
   - Ganti warna hex hard-coded di `MODE_THEME` agar memakai token CSS dari `src/styles/index.css`:
     - `pomodoro`: `timer: "text-timer-pomodoro-text"`, `button: "bg-timer-pomodoro text-cream hover:bg-timer-pomodoro/90 active:bg-timer-pomodoro/80"`
     - `short_break`: `timer: "text-timer-short-text"`, `button: "bg-timer-short text-forest hover:bg-timer-short/90 active:bg-timer-short/80"`
     - `long_break`: tetap `text-sage-soft` dan `bg-sage text-forest ...`.
   - Ubah interval update dari `250` ms ke `1000` ms.
   - Tambahkan navigasi keyboard pada `role="tablist"`:
     - Roving `tabIndex={active ? 0 : -1}` pada tiap `button[role="tab"]`.
     - Handler `onKeyDown` untuk `ArrowLeft` dan `ArrowRight` (wrap-around antar `MODE_OPTIONS`), memanggil `handleSelectMode(nextMode)` dan memindahkan fokus ke tab tujuan.
4. **`src/features/quota/QuotaCard.tsx` & `src/features/home/HomePage.tsx`**:
   - Ubah ukuran tombol `h-5 w-5` (refresh kuota & tambah agenda) menjadi `h-11 w-11 sm:h-7 sm:w-7`.
5. **`src/features/reminders/ReminderHub.tsx`**:
   - Ubah `h-[156px]` menjadi `min-h-[156px]`.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] `TopBar.tsx` memiliki `<TopBarClock />` terpisah, `aria-label="Pengaturan"`, dan CSS grid 3-kolom tanpa `lg:absolute` pada `TabNav`.
- [ ] `TimerPill.tsx` bebas warna hex hard-coded, kontras tombol >= 4.5:1, interval 1000ms, serta mendukung `ArrowLeft`/`ArrowRight` dengan roving `tabIndex`.
- [ ] `index.css` tidak memiliki wildcard `0.01ms !important` di `@media (prefers-reduced-motion: reduce)`.
- [ ] Tombol refresh kuota & tambah agenda minimal `h-11 w-11 sm:h-7 sm:w-7`.
- [ ] `ReminderHub.tsx` memakai `min-h-[156px]`.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `verification_command` berjalan dengan exit code `0`.
