---
task_id: T02
title: "Step 0.2 — Global Top Bar Haven, Tab Registry & Focus Mode"
depends_on:
  - T01
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "package.json"
  - "package-lock.json"
  - "src/App.tsx"
  - "src/styles/index.css"
  - "src/stores/uiStore.ts"
  - "src/app/tabs.ts"
  - "src/app/AppShell.tsx"
  - "src/components/layout/TopBar.tsx"
  - "src/components/layout/TabNav.tsx"
  - "src/components/layout/PlaceholderTab.tsx"
  - "src/components/layout/NotificationBell.tsx"
  - "src/components/layout/SyncButton.tsx"
  - "src/components/ui/Button.tsx"
  - "src/components/ui/IconButton.tsx"
  - "src/components/ui/EmptyState.tsx"
  - "src/features/timer/TimerPill.tsx"
  - "src/features/home/HomePage.tsx"
verification_command: "npm run typecheck && npm run test"
---

## 1. Tujuan Mikro
Membangun Global Top Bar permanen (`56px`) dengan navigasi 7 tab berbasis registry lazy-load, toggle Focus Mode yang menganimasikan grid 3 kolom, komponen tombol dasar, dan placeholder utilitas kanan (TimerPill, NotificationBell, SyncButton, Settings) + Toaster.

## 2. Konteks & Referensi (Read-Only)
- `plan_m0_m1.md` (§3.2, §3.3, §5.4, §5.6, §6 Step 0.2) — Spesifikasi TopBar, TabNav, registry `TABS`, `uiStore`, dan aturan aksesibilitas.
- `src/components/layout/HomeGrid.tsx` — Komponen grid 3 kolom dari Step 0.1.
- `src/styles/index.css` — Token tema dan CSS `.home-grid`.

## 3. Instruksi Implementasi Detail
1. **Instal paket Step 0.2:**
   - `npm install zustand sonner`
2. **Update CSS (`src/styles/index.css`):**
   - Ubah `--topbar-h` dari `0px` menjadi `56px`.
3. **Store UI (`src/stores/uiStore.ts`):**
   - Buat Zustand store dengan subset awal §5.4: `activeTab: TabId` (default `'home'`), `focusMode: boolean` (default `false`), `setTab(id: TabId)`, `toggleFocusMode()`.
4. **Komponen UI dasar (`src/components/ui/`):**
   - `Button.tsx`: varian `primary` (`bg-sage text-forest hover:bg-sage/90 rounded-[var(--radius-control)] h-9 px-3 font-medium`), `soft` (`bg-sage-soft/60 text-forest`), `ghost`, `danger`; semua teks di atas sage memakai `text-forest` (tanpa teks putih di atas sage).
   - `IconButton.tsx`: target klik minimal `32x32px`, wajib menerima `aria-label`, gaya `hover:bg-sand/60 text-forest-muted hover:text-forest`.
   - `EmptyState.tsx`: komponen reusable dengan judul, deskripsi opsional, dan slot aksi opsional.
5. **Registry tab & Shell (`src/app/`):**
   - `src/app/tabs.ts`: definisikan `TabId` (`'home' | 'analytics' | 'calendar' | 'tasks' | 'projects' | 'habits' | 'review'`), `TabDef`, dan `TABS` berurutan (`Home`, `Analytics`, `Calendar`, `Tasks`, `Projects`, `Habits`, `Daily Review`). Tab `home` me-load `../features/home/HomePage`, tab lainnya me-load `../components/layout/PlaceholderTab`.
   - `src/components/layout/PlaceholderTab.tsx`: merender `EmptyState` full-width dengan judul tab aktif dan pesan `"Tab ini dibangun di Milestone 3"`.
   - `src/features/home/HomePage.tsx`: merender `HomeGrid` dengan `focus={focusMode}` dan 3 kartu placeholder sementara dari Step 0.1.
   - `src/app/AppShell.tsx`: cache `React.lazy(def.load)` di `Map` agar tidak re-mount saat re-render; render `<TopBar />` diikuti `<main>` dengan `<Suspense>` untuk tab aktif.
6. **Top Bar & utilitas (`src/components/layout/` & `src/features/timer/`):**
   - `TabNav.tsx`: `role="tablist"`, tiap tab `role="tab"` + `aria-selected`, mendukung navigasi keyboard panah kiri/kanan (roving tabindex). Tab aktif `bg-sage text-forest rounded-full px-3 h-8`, non-aktif `text-forest-muted hover:bg-sand/60`.
   - `TimerPill.tsx`: pill statis `rounded-full bg-sand/70 h-8 px-3` dengan ikon `Timer` (lucide) + `25:00` (`tabular-nums`).
   - `NotificationBell.tsx`: `IconButton` ikon `Bell`, badge disembunyikan bila 0.
   - `SyncButton.tsx`: `IconButton` ikon `Cloud`.
   - `TopBar.tsx`: sticky `h-[56px] border-b border-sand px-4 flex items-center justify-between`. Kiri: lingkaran 28px `bg-sage` berisi ikon `Sprout` (forest, 16px) + `HAVEN` (`font-display font-semibold tracking-[0.14em] text-sm`). Tengah: `TabNav`. Kanan (`gap-1.5`): `TimerPill`, tombol Focus Mode (`Eye`/`EyeOff`, `aria-pressed`, dinonaktifkan saat `activeTab !== 'home'`), `NotificationBell`, `SyncButton`, tombol Settings (`Settings`, belum membuka dialog). Tanpa emoji.
7. **Update `src/App.tsx`:**
   - Render `<AppShell />` dan `<Toaster position="bottom-right" />` dari `sonner`.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] `TABS` memuat 7 tab berurutan sesuai spesifikasi dan di-load secara lazy melalui `AppShell`.
- [ ] `TopBar` menampilkan logo Tunas + `HAVEN`, `TabNav` (roving tabindex), dan seluruh utilitas kanan tanpa emoji.
- [ ] Toggle Focus Mode mengubah `data-focus` pada `HomeGrid` dan dinonaktifkan saat tab bukan `home`.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `verification_command` berjalan dengan exit code `0`.

### Catatan Verifikasi Manual (Setelah Worker Selesai — Jangan Dijalankan Worker)
- Jalankan `npm run tauri dev`: cek urutan 7 tab, pindah ke `Analytics` (full-width placeholder) lalu kembali ke `Home`, uji transisi Focus Mode (±280 ms, konten tengah maks 880px), dan cek navigasi keyboard `Tab` + panah kiri/kanan pada tablist.
