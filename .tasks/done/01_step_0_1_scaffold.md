---
task_id: T01
title: "Step 0.1 — Scaffolding Tauri v2, Design Tokens & Grid 24-52-24"
depends_on: []
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "package.json"
  - "package-lock.json"
  - "vite.config.ts"
  - "vitest.config.ts"
  - "tsconfig.json"
  - "tsconfig.node.json"
  - "index.html"
  - ".gitignore"
  - "src/main.tsx"
  - "src/App.tsx"
  - "src/vite-env.d.ts"
  - "src/styles/index.css"
  - "src/lib/cn.ts"
  - "src/lib/cn.test.ts"
  - "src/components/layout/HomeGrid.tsx"
  - "src/components/ui/Card.tsx"
  - "src-tauri/**"
verification_command: "npm run typecheck && npm run test && cargo test --manifest-path src-tauri/Cargo.toml"
---

## 1. Tujuan Mikro
Menyiapkan fondasi proyek Tauri v2 + React + TypeScript strict + Tailwind CSS v4 pada root `E:\02_workspace\dashboard-haven` (tanpa `git init` ulang), lengkap dengan token *Warm Organic Minimalism*, font self-hosted, konfigurasi Vitest, dan kerangka grid 3 kolom 24%–52%–24% statis.

## 2. Konteks & Referensi (Read-Only)
- `plan_m0_m1.md` (§1, §2, §3.1–§3.3, §6 Step 0.1) — Sumber desain token, struktur direktori, konfigurasi jendela, dan rincian teknis.
- `tech_spec.md` — Referensi arsitektur Thin-Rust Shell (jangan diubah).
- `blueprint_dashboard_produktivitas.md` — Referensi visual dan palet inti (jangan diubah).

## 3. Instruksi Implementasi Detail
1. **Prasyarat toolchain Rust:** Pastikan environment memakai toolchain Rust di `E:\dev\rust` (`CARGO_HOME=E:\dev\rust\.cargo`, `RUSTUP_HOME=E:\dev\rust\.rustup`). **Jangan** menjalankan `git init` karena repositori git sudah ada di `E:\02_workspace\dashboard-haven`. Jangan sentuh `docs/`, `tools/`, `.tasks/`, `src/smoke_hello.py`, `plan_m0_m1.md`, `tech_spec.md`, atau `blueprint_dashboard_produktivitas.md`.
2. **Scaffold di subfolder sementara lalu pindahkan ke root:**
   - Jalankan `npm create tauri-app@latest haven -- --template react-ts --manager npm --identifier com.haven.app --yes`.
   - Pindahkan isi `.\haven` ke root `E:\02_workspace\dashboard-haven` tanpa menimpa file repo yang sudah ada (gabungkan entri `.gitignore` jika perlu; pertahankan `src/smoke_hello.py`), lalu hapus folder `.\haven`.
   - Hapus aset demo template: `src/App.css`, `src/assets/react.svg`, `public/vite.svg`, `public/tauri.svg`.
3. **Instal paket Step 0.1:**
   - `npm install`
   - `npm install lucide-react clsx @fontsource-variable/inter @fontsource-variable/plus-jakarta-sans`
   - `npm install -D tailwindcss @tailwindcss/vite vitest`
4. **Konfigurasi build & test:**
   - `vite.config.ts`: tambahkan `tailwindcss()` dari `@tailwindcss/vite` di `plugins`; pertahankan port `1420`, `clearScreen: false`, dan ignore `src-tauri`.
   - `package.json`: tambahkan scripts `"typecheck": "tsc --noEmit"` dan `"test": "vitest run"`.
   - `vitest.config.ts`: konfigurasi `test: { environment: 'node', env: { TZ: 'Asia/Makassar' } }`.
5. **Konfigurasi Tauri (`src-tauri/`):**
   - `src-tauri/tauri.conf.json`: set `productName: "Haven"`, `identifier: "com.haven.app"`, dan `app.windows[0]` = `{ "label": "main", "title": "Haven", "width": 1440, "height": 900, "minWidth": 1200, "minHeight": 720, "center": true, "backgroundColor": "#f7f2e8" }`.
   - `src-tauri/src/lib.rs`: hapus command demo `greet` dan bersihkan `invoke_handler`.
6. **Design tokens & CSS (`src/styles/index.css`):**
   - Tulis seluruh `@import "tailwindcss";`, blok `@theme` (§3.1 `plan_m0_m1.md`: palet inti `#f7f2e8`, `#e1ddc8`, `#b1c9a3`, `#8fb28b`, `#2C362E` + turunan/semantik `forest-muted`, `sand-strong`, `warn`, `warn-soft`, `danger`, `danger-soft`, `event-personal`, font, skala teks, radius, shadow, easing), base rules, dan CSS `.home-grid` (§3.3).
   - Untuk Step 0.1, set `--topbar-h: 0px;` sementara di `:root` (akan diubah ke `56px` di Step 0.2).
7. **Entry & komponen dasar:**
   - `src/main.tsx`: import `@fontsource-variable/inter`, `@fontsource-variable/plus-jakarta-sans`, dan `./styles/index.css`.
   - `src/lib/cn.ts` + `src/lib/cn.test.ts`: `export const cn = (...a: ClassValue[]) => clsx(a)` beserta unit test minimal (`cn('a', false && 'b') === 'a'`).
   - `src/components/ui/Card.tsx`: kartu dengan kelas `bg-cream border border-sand rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-4`.
   - `src/components/layout/HomeGrid.tsx`: `HomeGrid({ left, center, right, focus })` merender `<div className="home-grid" data-focus={focus}>` dengan 3 `<section>` (`home-side` aria-label `"Kalender & Agenda"`, `home-center` > `home-center-inner` aria-label `"Area Fokus Utama"`, `home-side` aria-label `"Hub, Habit & Review"`).
   - `src/App.tsx`: render sementara `<HomeGrid focus={false} left={<Card>Kalender</Card>} center={<Card>Area Fokus Utama</Card>} right={<Card>Hub, Habit & Review</Card>} />`. Tanpa emoji di UI.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] Struktur scaffold Tauri v2 + React TS + Tailwind v4 terpasang di `E:\02_workspace\dashboard-haven` tanpa menghapus/merusak file repo awal.
- [ ] `src/styles/index.css` memuat seluruh token `@theme` dan kelas `.home-grid` sesuai `plan_m0_m1.md` §3.1 & §3.3.
- [ ] `src/lib/cn.test.ts` lulus di Vitest (`TZ=Asia/Makassar`).
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `verification_command` berjalan dengan exit code `0`.

### Catatan Verifikasi Manual (Setelah Worker Selesai — Jangan Dijalankan Worker)
- Jalankan `npm run tauri dev` dan cek jendela "Haven" 1440×900 (min 1200×720), latar `#f7f2e8` tanpa kilatan putih, proporsi grid 24/52/24, dan font `Inter Variable` aktif secara offline.
- Jalankan audit kontras `ux-ui-gates` untuk pasangan `forest/cream`, `forest-muted/cream`, `forest-muted/sand`, dan `forest/sage` (jika < 4.5:1 untuk teks kecil, naikkan campuran `forest-muted`).
