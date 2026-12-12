# Ringkasan Teknologi Haven

Dokumen ini adalah ringkasan mandiri stack dan keputusan desain aplikasi
Haven. Tujuannya agar orang lain dapat memahami konteks proyek tanpa membaca
kode terlebih dahulu, terutama saat dimintai saran teknis atau desain.

Terakhir diverifikasi dari `package.json`, `src-tauri/Cargo.toml`,
`src/styles/index.css`, dan `DESIGN.md` pada 12 Desember 2026.

## 1. Gambaran proyek

Haven adalah aplikasi desktop dashboard produktivitas pribadi. Fitur utamanya
meliputi tugas, proyek, kalender dan agenda, kebiasaan, catatan, timer,
pengingat, kuota, ringkasan/review harian, sinkronisasi, dan pengaturan.

Aplikasi ini bukan aplikasi web publik dan bukan aplikasi mobile. Aplikasi
berjalan sebagai program desktop dengan antarmuka web di dalam WebView.

## 2. Ringkasan stack

| Lapisan | Teknologi |
| --- | --- |
| Shell desktop | Tauri 2 berbasis Rust |
| Antarmuka | React 19 |
| Bahasa | TypeScript 6 |
| Build frontend | Vite 8 dengan `@vitejs/plugin-react` |
| Styling | Tailwind CSS v4 dengan `@tailwindcss/vite` |
| Komponen primitive | Radix UI untuk Dialog dan Popover |
| Ikon | Lucide melalui `lucide-react` |
| Notifikasi UI | Sonner |
| State aplikasi | Zustand |
| State server/query | TanStack Query 5 |
| Database lokal | SQLite melalui `tauri-plugin-sql` dan `sqlx` |
| Tanggal | `date-fns` |
| Font | Fontsource Variable |
| Test | Vitest |

Versi persis dapat berubah. Sumber kebenarannya adalah `package.json` untuk
frontend dan `src-tauri/Cargo.toml` untuk Rust.

## 3. Arsitektur aplikasi

Tauri menjalankan dua sisi:

1. Sisi Rust di `src-tauri/` menangani jendela aplikasi, akses sistem operasi,
   plugin, dan sebagian akses database.
2. Sisi web di `src/` menangani seluruh antarmuka yang dilihat pengguna.

Plugin Tauri yang dipakai antara lain dialog, filesystem, opener, SQL/SQLite,
notification, global shortcut, single-instance, dan tray icon.

Struktur frontend secara umum:

```text
src/
  app/          komponen gerbang aplikasi dan shell utama
  components/
    layout/     TopBar, TabNav, dan layout aplikasi
    ui/         Button, Dialog, Popover, Select, dan kontrol dasar
  features/     fitur berdasarkan domain, misalnya tasks dan calendar
  db/           client SQLite, migrasi, dan repository
  stores/       Zustand store, saat ini timer dan UI
  hooks/        hook bersama
  lib/          utilitas bersama
  styles/       CSS global dan design token
  types/        tipe bersama
```

Aplikasi tidak menggunakan React Router. Navigasi utama dikelola di dalam
app shell. State global ringan disimpan dengan Zustand. Data yang berasal dari
database diakses dengan TanStack Query dan repository layer di `src/db/`.
Komponen tidak diasumsikan mengakses SQLite secara langsung.

## 4. UI/UX

Aplikasi mengikuti pola komponen buatan sendiri di `src/components/ui/`.
Pola ini mirip shadcn/ui dari sisi komposisi komponen, tetapi proyek tidak
memasang paket shadcn. Hanya primitive Radix yang dibutuhkan yang dipakai,
khususnya Dialog dan Popover. Kontrol lain dibuat langsung dengan Tailwind.

Tailwind CSS v4 digunakan sebagai utility-first CSS framework. Tidak ada
styled-components, CSS Modules, atau CSS-in-JS. Nilai desain bersama disimpan
sebagai token pada blok `@theme` di `src/styles/index.css`, misalnya:

- warna: cream, sand, sage, sage-soft, dan forest;
- turunan semantik seperti `forest-muted`, `sage-strong`, `warn`, dan `danger`;
- tipografi dan ukuran teks;
- radius untuk kontrol, kartu, fokus, dan sel tanggal;
- bayangan kartu dan overlay;
- lebar dialog, popover, dan layout;
- durasi dan easing animasi.

Font yang benar-benar dimuat di aplikasi adalah:

- Plus Jakarta Sans Variable untuk judul dan display;
- Manrope Variable untuk teks UI utama;
- DM Sans Variable untuk teks kecil.

Catatan: `DESIGN.md` masih menyebut Inter, padahal build aplikasi memuat
Manrope dan DM Sans. Untuk diskusi teknis, kode di `src/main.tsx` dan
`src/styles/index.css` lebih dapat dipercaya daripada kalimat tersebut.

### Arah visual

Arah visual proyek bernama **Warm Organic Minimalism**. Prinsip utamanya:

- latar krem hangat dan permukaan pasir untuk mengurangi kesan putih murni;
- aksen sage sebagai aksen utama;
- teks hijau arang agar tetap terbaca;
- kartu utama relatif datar, sedangkan shadow dipakai pada Dialog dan Popover;
- mode terang permanen (`color-scheme: light`); dark mode sengaja tidak ada
  dalam cakupan saat ini;
- dial desain yang ditulis di `DESIGN.md`: ENERGY 1, RHYTHM 2, MOTION 1.

## 5. Animasi

Animasi dibuat dengan CSS native dan transisi Tailwind. Proyek **tidak**
menggunakan Framer Motion/Motion, GSAP, Lottie, library animasi React, atau
animasi bawaan Radix pada Dialog dan Popover.

Keyframe utama ada di `src/styles/index.css`, antara lain:

- drift masuk dari kiri/kanan untuk panel;
- fade untuk pergantian tampilan kalender dan agenda;
- wave judul dan grid bulan saat berpindah bulan;
- pop untuk penanda hari ini;
- progress-fill untuk progress bar;
- animasi naik/turun untuk tampilan Hijriah;
- reveal untuk pengingat.

Karakter animasinya sengaja tenang dan fungsional:

- durasi umum sekitar 100–450 milidetik;
- easing dominan `cubic-bezier(0.22, 1, 0.36, 1)`;
- animasi hanya untuk perubahan status, hover/active, pergantian tanggal,
  dan Focus Mode;
- tidak ada animasi loop dekoratif terus-menerus.

Aksesibilitas gerak ditangani secara eksplisit. Media query
`prefers-reduced-motion: reduce` mematikan atau memperpendek hampir semua
animasi. Beberapa komponen juga memakai varian `motion-reduce:` Tailwind dan
pemeriksaan `window.matchMedia("(prefers-reduced-motion: reduce)")` di
JavaScript saat animasi dikendalikan oleh state.

## 6. Keputusan penting

Keputusan berikut adalah konteks yang perlu diketahui sebelum memberi saran:

- Tauri dipilih sebagai shell desktop, bukan Electron.
- React dipakai sebagai SPA yang dibundle Vite, bukan Next.js atau framework
  server-side.
- Tailwind v4 adalah satu-satunya sistem styling utama.
- Token desain disimpan sebagai CSS variables melalui `@theme`, bukan di
  JavaScript.
- Zustand menangani state aplikasi yang ringan; TanStack Query menangani
  pengambilan data dan cache.
- Animasi dipertahankan sebagai CSS native agar ringan dan sesuai prinsip
  MOTION 1.
- Dark mode tidak termasuk cakupan M1 karena palet terang adalah keputusan
  desain yang disengaja.
- SQLite lokal adalah bagian dari arsitektur, dengan migrasi dan repository
  di sisi aplikasi.

## 7. Pertanyaan yang relevan untuk didiskusikan

Dokumen ini tidak menetapkan jawaban atas pertanyaan berikut. Pertanyaan ini
hanya daftar topik agar diskusi dengan orang lain lebih terarah:

1. Apakah animasi CSS native ini cukup, atau ada transisi kompleks yang
   membutuhkan Motion/Framer Motion atau GSAP?
2. Apakah kombinasi Zustand, TanStack Query, dan repository SQLite sudah
   memiliki batas tanggung jawab yang jelas?
3. Apakah Tailwind v4 `@theme` adalah cara terbaik untuk mengelola token,
   atau sebaiknya token dipisah ke file atau format khusus?
4. Apakah komponen buatan sendiri berbasis Radix perlu distandardisasi lebih
   lanjut, misalnya memakai pola shadcn/ui secara eksplisit?
5. Bagaimana konsistensi tampilan dan perilaku di WebView2 Windows
   dibandingkan WebView platform lain?
6. Apakah perilaku `prefers-reduced-motion` sudah cukup konsisten di semua
   animasi JavaScript dan CSS?
7. Apakah font lokal Fontsource dan pemisahan tiga keluarga font masih masuk
   akal untuk ukuran aplikasi desktop?
8. Apakah navigasi tanpa React Router akan tetap aman saat jumlah halaman dan
   deep link bertambah?

## 8. File acuan utama

- `package.json` — dependensi dan skrip frontend;
- `vite.config.ts` — konfigurasi Vite, React, dan Tailwind;
- `src/main.tsx` — font dan CSS global yang dimuat;
- `src/styles/index.css` — design token, layout global, dan animasi;
- `src/components/ui/` — kontrol UI buatan sendiri;
- `src/features/` — fitur berdasarkan domain;
- `src/db/` — SQLite, migrasi, dan repository;
- `src/stores/` — Zustand stores;
- `src-tauri/Cargo.toml` — dependensi Rust dan plugin Tauri;
- `DESIGN.md` — arah visual ringkas, dengan catatan soal font di atas.
