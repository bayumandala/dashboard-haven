# DESIGN_HAVEN.md — Standar Desain Tunggal Dashboard Haven

> **Sumber Kebenaran Tunggal (Single Source of Truth):** Halaman `Home` ([HomePage.tsx](src/features/home/HomePage.tsx)), komponen layout & UI terkait, serta konfigurasi token global di [src/styles/index.css](src/styles/index.css).
> Semua halaman fitur lain (`calendar`, `tasks`, `projects`, `agent`, `habits`, `analytics`, `review`) wajib mengikuti seluruh token, struktur, kerapatan visual, dan ritme animasi dokumen ini.

---

## 1. Struktur & Layout (`frontend-ui-engineering`)

### 1.1 Shell & Container Global
- **TopBar:** Sticky di atas (`sticky top-0 z-10 bg-cream px-3 pt-3`), membungkus `<header>` berbentuk kartu mengambang (`min-h-12 rounded-[var(--radius-card)] border border-sand bg-cream px-3 sm:px-4 shadow-[var(--shadow-card)]`). Tinggi referensi `--topbar-h: 60px`.
- **Main Area (`AppShell`):**
  - Halaman kanvas penuh (`home`, `agent`): merender grid penuh langsung di bawah `TopBar`.
  - Halaman konten standar (`calendar`, `tasks`, `projects`, `habits`, `analytics`, `review`): dibungkus `<DriftColumn className="mx-auto w-full max-w-[1440px] p-4 sm:p-6">`.
- **Viewport Height Budget (Desktop `lg`):** `height: calc(100dvh - var(--topbar-h))` untuk layout berbasis kolom independen (`.home-grid`) dengan `overflow-y-auto` per kolom agar halaman terasa seperti kokpit kerja yang tenang.

### 1.2 Grid, Flex & Breakpoints Responsif
- **Mobile (`< 640px`):** 1 kolom (`grid-template-columns: minmax(0, 1fr)`), padding tepi `--space-side: 12px` (`p-3`) atau `p-4` pada halaman standar, target sentuh minimum `min-h-11` (`44px`).
- **Tablet (`640px – 1023px`, `sm`):** 2 kolom seimbang untuk panel samping, area utama dapat merentang penuh (`grid-column: 1 / -1`), padding kontrol menyusut ke desktop density (`sm:h-9` / `sm:min-h-9`, `sm:h-8 sm:w-8` untuk `IconButton`).
- **Desktop (`>= 1024px`, `lg`):**
  - Pada lebar 1024–1279 px, kolom kanan bergantian menampilkan panel pribadi atau kuota dan proyek.
  - Mulai 1280 px, setiap kolom samping memakai `clamp(244px,19%,310px)`. Area kerja utama mengisi sisa ruang. Kolom kosong tidak mengambil tempat.
  - Fokus menyisakan Quick Capture dan tugas. Deep Focus menampilkan satu tugas pilihan beserta timer. Area tengah memiliki lebar maksimum 880 px.
  - Tekan `Ctrl Shift P` untuk membuka perintah dan mengatur tampilan, urutan dan visibilitas panel. Gunakan seret dan lepas atau pilihan kolom untuk memindahkan panel. Tombol Naik dan Turun mengubah urutan dalam kolom. Preferensi ini tersimpan di perangkat.
  - Halaman multi-kolom lain mengikuti ritme gap `gap-4` antar kartu/kolom dan `gap-3` / `gap-2` di dalam kartu.

### 1.3 Hierarki Komponen & Kerapatan Visual
- **Heading Halaman:** Satu `<h1>` per halaman (`font-display font-bold text-xl text-forest` atau `sr-only` pada kokpit Home).
- **Header Panel:** Wajib menggunakan `<SectionHeader title="..." right={...} />` (`h2` `font-display font-semibold text-sm text-forest`, sejajar flex `items-center justify-between gap-2`).
- **Permukaan Kartu:** Wajib menggunakan `<Card>` (default `p-4`) atau `<Card compact>` (`p-3`) untuk kepadatan tinggi seperti panel Home. Jangan membuat div kartu manual dengan shadow/radius ad-hoc.
- **Scroll Internal Panel:** Kontainer daftar panjang menggunakan `min-h-0 flex-1 overflow-y-auto` dengan kompensasi padding scrollbar `lg:-mr-3 lg:pr-1 lg:[scrollbar-gutter:stable]` bila berada di dalam `Card compact`.
- **Aksesibilitas (WCAG 2.1 AA):**
  - `:focus-visible` global: `outline: 2px solid var(--color-forest); outline-offset: 2px`.
  - Target sentuh mobile `44px` (`h-11` / `min-h-11`), desktop `36px` (`sm:h-9`) untuk tombol/input dan `32px` (`sm:h-8`) untuk tombol ikon.
  - Status tidak pernah hanya mengandalkan warna (selalu disertai teks, angka, atau ikon).
  - Empty, loading, dan error state eksplisit menggunakan `<EmptyState>` atau teks semantik `text-forest-muted` / `text-danger`.

---

### 1.4 Perilaku panel dan data

- Beranda menampilkan ringkasan pagi sebelum pukul 12.00, lalu ringkasan siang. Mulai pukul 17.00, ringkasan malam memuat kebiasaan dan menit sesi fokus yang tercatat berdasarkan tanggal mulai lokal.
- Di Fokus mendalam, Akhiri sesi memakai durasi aktual sesuai aturan timer. Centang tugas secara terpisah untuk menandainya selesai.
- Kalender mingguan memakai skala 24 jam dengan garis posisi waktu pada hari ini. Interval beririsan tetap memiliki baris agenda masing-masing.
- Email memakai status baca Classic Outlook saat sinkronisasi terakhir jika tersedia. Penanda lokal hanya berlaku untuk pesan tanpa status Outlook. Haven tidak mengubah status baca di Outlook.
- Tunda pengingat berlaku untuk sesi berjalan. Durasi agenda dibatasi agar pengingat dijadwalkan sebelum waktu mulai.

## 2. Design System & Token (`ui-ux-design-system`)

### 2.1 Palet Warna (Warm Botanical Paper — Light Mode)
| Token CSS | Nilai | Peran Semantik |
|---|---|---|
| `--color-cream` | `#f7f2e8` | Kanvas utama & permukaan kartu |
| `--color-sand` | `#e1ddc8` | Border kartu, divider, track progress bar, permukaan sekunder |
| `--color-sand-strong` | `color-mix(in srgb, #e1ddc8 70%, #2C362E 8%)` | Border / hover penekanan di atas sand |
| `--color-sage-soft` | `#b1c9a3` | Highlight lembut, tombol `soft`, badge kategori, tombol `+` bulat |
| `--color-sage` | `#8fb28b` | Primary CTA, tanggal terpilih, progress fill |
| `--color-sage-strong` | `#4e6f4c` | Indikator/ikon sage non-teks (kontras `>= 3:1` di atas cream) |
| `--color-forest` | `#2C362E` | Teks utama, judul, angka KPI, ikon aktif, ring fokus |
| `--color-forest-muted` | `color-mix(in srgb, #2C362E 78%, #f7f2e8)` | Metadata, sub-teks, label non-aktif |
| `--color-control-border` | `#868b80` | Border input/select/kontrol interaktif (`>= 3:1` di atas cream) |
| `--color-warn` / `warn-strong` / `warn-text` / `warn-soft` | `#c79a4e` / `#9c6d1c` / `#7d5616` / `#efe0bf` | Peringatan, status berisiko, deadline dekat |
| `--color-danger` / `danger-soft` | `#923e28` / `#efd5c9` | Error, overdue, aksi destruktif (terakota redup) |
| Active Segmented Pill | Sage Soft dan teks Forest | Tab dan filter aktif |
| Paper | `#FBF8F1` | Header, Quick Capture dan prioritas |
| Paper Raised | `#FDFBF6` | Dialog dan popover |
| Sand Soft | `#F0ECDD` | Catatan kecil dan tombol sekunder |
| Sage Mist | `#E8EFE2` | Sorotan dan pilihan |
| `--color-outlook` / `outlook-deep` | `#0078d4` / `#0b5a8a` | Penanda agenda/email Outlook |
| `--color-google` / `google-deep` | `#bc5a50` / `#94403a` | Penanda agenda Google |
| `--color-event-personal` | `#6b7a73` | Penanda agenda personal |

> **Aturan Keras:** Dilarang menggunakan warna mentah di luar token Haven (mis. `slate-*`, `gray-*`, `blue-*`, `emerald-*`, `red-*`, `purple-*`, `bg-white`) kecuali aksen ink `#1E252E` / `#F7F5F0` untuk active sliding pill atau warna kategori resmi di `Badge.tsx`.

### 2.2 Tipografi
- **Display / Judul / KPI (`--font-display`):** `Plus Jakarta Sans Variable`, `font-weight: 700` (otomatis untuk `h1, h2, h3, .font-display, .text-md, .text-lg, .text-xl, .text-kpi`).
- **Body (`--font-sans`):** `Manrope Variable`, default `text-base` (`14px`), antialiased.
- **Metadata / Micro (`--font-small`):** `DM Sans Variable`, otomatis untuk `.text-xs`, `.text-[11px]`, `.text-[10px]`.
- **Skala Ukuran:**
  - `--text-xs`: `12px` (badge, metadata, timestamp)
  - `--text-sm`: `13px` (judul panel `SectionHeader`, tombol, input, item daftar)
  - `--text-base`: `14px` (teks tubuh default)
  - `--text-md`: `16px` (sub-judul / judul kartu penting)
  - `--text-lg`: `18px` (judul section besar)
  - `--text-xl`: `24px` (judul halaman `h1`)
  - `--text-kpi`: `28px` (angka KPI utama — selalu kombinasikan dengan `tabular-nums`)

### 2.3 Spacing, Radius & Shadow
- **Spacing:** Skala 4px (`gap-1` 4px, `gap-2` 8px, `gap-3` 12px, `gap-4` 16px). Padding kartu: `p-3` (`compact`) atau `p-4` (default).
- **Border Radius:**
  - `--radius-card: 14px` (kartu, panel, header)
  - `--radius-control: 12px` (tombol, input, select, tab item, row interaktif)
  - `--radius-day: 10px` (sel tanggal kalender)
  - `--radius-focus: 6px` (indikator kecil)
  - `rounded-full` (badge, pill filter, tombol ikon bulat `+` / refresh, progress bar)
- **Border:** `1px solid var(--color-sand)` untuk kartu & pemisah; `1px solid var(--color-control-border)` untuk input & kontrol form.
- **Shadow:**
  - `--shadow-card`: `0 3px 9px rgb(44 54 46 / .045), 0 1px 2px rgb(44 54 46 / .03)` (otomatis diterapkan oleh `<Card>`).
  - `--shadow-overlay`: `0 4px 16px rgb(44 54 46 / 0.10), 12px 32px rgb(44 54 46 / 0.08)` (dialog, popover, toast).

### 2.4 Varian Komponen Standar (Reuse First)
- **`Card`** (`src/components/ui/Card.tsx`): `bg-cream border border-sand rounded-[var(--radius-card)] shadow-[var(--shadow-card)]` + animasi perubahan tinggi otomatis via `useAnimatedHeight`.
- **`SectionHeader`** (`src/components/ui/SectionHeader.tsx`): judul panel `text-sm font-display font-semibold text-forest` + slot aksi kanan.
- **`Button`** (`src/components/ui/Button.tsx`): varian `primary` (`bg-sage`), `soft` (`bg-sage-soft/60`), `ghost` (`hover:bg-sand/60`), `danger` (`bg-danger-soft text-danger`). Selalu membawa kelas `.pressable`.
- **`IconButton`** (`src/components/ui/IconButton.tsx`): tombol ikon `h-11 w-11 sm:h-8 sm:w-8`, `.pressable`, wajib `aria-label`.
- **Circular Micro-Action Button (Home pattern):** `inline-flex h-11 w-11 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-full bg-sage-soft/70 text-forest transition-colors hover:bg-sage-soft pressable` (untuk tombol `+` / refresh di kanan `SectionHeader`).
- **`Badge`** (`src/components/ui/Badge.tsx`): `rounded-full px-2 py-0.5 text-xs`, varian `category`, `pribadi`, `kerja`, `high`, `med`, `low`, `danger`.
- **`TextField` / `Select` / `Collapsible` / `EmptyState` / `Dialog` / `Popover` / `Tooltip` / `RoundCheckbox` / `DotRating`**: gunakan ulang dari `src/components/ui/`.

---

## 3. Pola Animasi (`animate-ui` selaras Haven Native Motion)

### 3.1 Mesin & Kurva Easing
Haven tidak memakai runtime animasi berat; seluruh gerakan dibangun dengan **CSS Keyframes + Transitions + WAAPI (`useAnimatedHeight`)** yang konsisten, ringan, dan patuh `prefers-reduced-motion`:
- **Kurva Utama (`--ease-haven`):** `cubic-bezier(0.22, 1, 0.36, 1)` (deceleration organik, cepat memulai dan mendarat tenang — selaras aturan ease-out Animate UI).
- **Kurva Grid (`--ease-soft`):** `cubic-bezier(.2, .8, .2, 1)` untuk transisi layout kolom (`280ms`).
- **Exit Popover/Dialog:** `ease-in` singkat `130ms` (`haven-pop-out`) agar overlay cepat menyingkir.

### 3.2 Primitif Motion Baku Haven
| Peran | Kelas / Mekanisme | Durasi & Kurva | Catatan Penggunaan |
|---|---|---|---|
| **Transisi Halaman / Kolom** | `<DriftColumn index={i} total={n}>` (`.drift-from-right` / `.drift-from-left` / `.drift-fade`) | `260ms` (`280ms` di `.home-grid`), stagger `35ms` per kolom (maks 4 langkah), `--ease-haven` | Arah mengikuti perpindahan tab (`useNavigationDirection`). |
| **Stagger Item Daftar** | `.task-row-in` / `.email-row-in` | `280ms` `--ease-haven` `backwards`, `translateY(6px)` -> `0`, delay `Math.min(i, 8) * 45–90ms` | Untuk baris tugas, kartu proyek, item daftar yang muncul saat filter/mount. |
| **Tactile Press** | `.pressable` | `transform 120ms var(--ease-haven)`, `:active` `scale(0.97)` | Terpasang di `Button`, `IconButton`, kartu/tombol klik interaktif. Tidak ada hover scale. |
| **Hover Permukaan** | `transition-colors duration-150` / `200` | `150ms–200ms ease` | Hanya ubah warna latar/teks/border (`hover:bg-sand/40` atau `hover:bg-sand/60`), tanpa lompatan layout. |
| **Expand / Collapse** | `<Collapsible>` (`.expand-grid` + `.collapsible-toggle`) | `220ms var(--ease-haven)` via `grid-template-rows: 0fr -> 1fr` | Zero-JS height reveal, kompatibel dengan `Card` (`useAnimatedHeight`). |
| **Perubahan Tinggi Kartu** | `useAnimatedHeight` (built-in di `<Card>`) | `220ms var(--ease-haven)` via WAAPI | Kartu memanjang/memendek mulus saat isi berubah, otomatis nonaktif saat resize lebar. |
| **Progress Bar Fill** | `.progress-fill` dengan `--progress` & `scaleX` | `900ms var(--ease-haven)` (delay `120ms` saat mount) | Selalu GPU-composited (`transform: scaleX`), bukan animasi `width`. |
| **Overlay & Tooltip** | `[data-slot="dialog-content"]`, `popover-content`, `tooltip-content` | Masuk `180ms–220ms` `--ease-haven`, keluar `130ms–150ms` | Sudah built-in di komponen `Dialog`, `Popover`, `Tooltip`. |
| **Sliding Indicator Pill** | Pola `TabNav` / `ProjectsPanel` (`#1E252E`) | Leading edge `240ms`, trailing edge `260ms` delay `45ms`, `--ease-haven` | Efek elastis halus pada segmented filter & tab utama. |
| **Checkbox & Strikethrough** | `.task-check-path` (`220ms`) & `.task-strike` (`340ms` delay `70ms`) | `--ease-haven` | Garis coret digambar progresif dari kiri ke kanan. |

### 3.3 Aturan Reduced Motion (`@media (prefers-reduced-motion: reduce)`)
- Semua translasi (`drift`, `row-in`, `pop`, `tooltip`) otomatis turun menjadi fade singkat `100ms–120ms` tanpa pergeseran posisi.
- `.pressable`, `.expand-grid`, `.progress-fill`, dan `useAnimatedHeight` menonaktifkan transform/transisi gerak agar tetap nyaman bagi pengguna sensitif gerak.
