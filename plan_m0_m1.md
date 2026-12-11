# Haven — Implementation Plan Milestone 0 & Milestone 1

> **Untuk eksekutor (manusia/agen):** kerjakan per Micro-Step secara berurutan. Checkbox `- [ ]` dipakai untuk tracking. Setiap step **wajib** diakhiri `npm run tauri dev` hijau + DoD terpenuhi + commit, sebelum lanjut.

**Goal:** Membangun fondasi Tauri v2 + halaman Home *Haven* yang 100% siap dipakai harian (M0 + M1), dengan kontrak ekstensi M2/M3 terkunci sehingga tidak perlu refactor.

**Architecture:** *Thin-Rust Shell*. Semua UI, state, dan CRUD ada di React/TypeScript lewat `tauri-plugin-sql`. Rust hanya untuk: path DB `%LOCALAPPDATA%`, global shortcut, timer coordinator + toast, tray/close-to-tray, single-instance, dan backup `VACUUM INTO`.

**Tech Stack:** Tauri v2 · React (template, 18+/19) · Vite · TypeScript strict · Tailwind CSS v4 (`@tailwindcss/vite`) · SQLite (`tauri-plugin-sql` → sqlx 0.8) · TanStack Query v5 · Zustand · Radix (Dialog/Popover) · lucide-react · date-fns · sonner · Vitest.

**Spec (SSOT):** [blueprint_dashboard_produktivitas.md](file:///e:/02_workspace/dashboard/blueprint_dashboard_produktivitas.md) · [tech_spec.md](file:///e:/02_workspace/dashboard/tech_spec.md)

---

## User Review Required

> [!IMPORTANT]
> **Granularitas sub-step.** Roadmap `tech_spec.md` membundel beberapa widget dalam Step 1.1, 1.2, 1.3, dan 1.5. Ini bertentangan dengan aturan "1 Micro-Step = 1 komponen". Penomoran 8 step tetap saya pertahankan, tetapi step yang dibundel saya pecah menjadi **sub-step** yang masing-masing runnable, punya DoD sendiri, dan di-commit sendiri:
> `1.1a/b` · `1.2a/b` · `1.3a/b` · `1.5a/b/c/d/e` → total **15 commit point**.

> [!IMPORTANT]
> **Penambahan kecil di luar spesifikasi (agar benar-benar bisa dipakai harian sebelum M3):**
> 1. **Seksi `Inbox (n)` collapsible** di bawah Tugas Pendukung (Step 1.2b), berisi aksi `→ Hari Ini` / `→ MIT` / `Hapus`. Tanpa ini, hasil Quick Capture tidak terlihat sampai Tab `Tasks` jadi di M3.
> 2. **Dialog `Kelola Habit`** (Step 1.5c) untuk tambah/edit/arsip habit. Tanpa dialog ini, tabel `habits` kosong sampai M3.
> 3. **Daftar tugas proyek + tambah tugas di `ProjectDialog`** (Step 1.4). Tanpa ini, progres proyek selamanya 0%.
> 4. **Edit/hapus event lokal** (Step 1.1b).
> 5. **Token warna semantik tambahan** di luar 5 warna palet (lihat §3): `warn`, `danger`, dan `event-personal`. Dipakai untuk lencana `Berisiko`/`Terhambat`/`Overdue` dan batang agenda Google, karena palet inti tidak punya warna peringatan.

> [!WARNING]
> **Penyesuaian teknis terhadap `tech_spec.md` (tujuan spesifikasi tetap, caranya diperjelas):**
> - **Lokasi DB.** `tauri-plugin-sql` bawaannya me-resolve `sqlite:haven.db` ke `app_config_dir` = `%APPDATA%\com.haven.app` (*Roaming*, bisa ikut tersinkron di profil domain kantor). Karena itu Rust akan menyuplai **path absolut** `%LOCALAPPDATA%\com.haven.app\haven.db` lewat command `get_app_paths`, dan frontend memanggil `Database.load('sqlite:' + dbPath)`. Ini diverifikasi sebagai *spike* pertama di Step 0.3 (ada fallback).
> - **PRAGMA per-koneksi.** Plugin memakai *connection pool* sqlx. `foreign_keys=ON` dan `busy_timeout=5000` adalah **default sqlx untuk setiap koneksi pool**, sedangkan `journal_mode=WAL` **persisten di file DB** dan diset sekali saat init. Ketiganya diverifikasi dengan query `PRAGMA` dan ditampilkan di Settings → Diagnostik.
> - **Tidak ada transaksi lintas pemanggilan `execute()`.** Pool bisa memakai koneksi berbeda di tiap pemanggilan. Migrasi dijalankan sebagai **satu** string multi-statement `BEGIN; …; COMMIT;`. Operasi multi-baris di aplikasi harus berupa satu statement atau idempoten.
> - **Background ticker Rust = otoritas tunggal untuk "sesi selesai".** Rust yang memunculkan Toast dan mengirim event `timer://finished`. JS tidak pernah mem-*finalize* dari tick-nya sendiri, supaya tidak terjadi toast ganda atau *race*.
> - **Notifikasi dikirim dari Rust** (`tauri_plugin_notification` di sisi Rust), jadi tidak perlu paket JS maupun izin capability untuk notifikasi.

## Open Questions

> [!IMPORTANT]
> 1. **Lokasi toolchain Rust:** `tech_spec.md` mencontohkan `D:\dev\rust`. Drive C tersisa 14,3 GB, D 33,7 GB, E 361,8 GB (proyek juga di E). **Rekomendasi saya: `E:\dev\rust`** (cache Cargo + target build Tauri bisa 3–6 GB). Setuju E, atau tetap D?
> 2. **Restore 1-klik:** roadmap menaruhnya di Step 3.3. Di rencana ini, command `restore_database` hanya didefinisikan kontraknya (§5.3), lalu diimplementasikan di M3. File backup tetap berupa `.db` SQLite valid yang bisa dipulihkan manual. Mau tetap di M3, atau ditarik ke Step 1.5d?
> 3. **Awal minggu mini-kalender:** blueprint memakai **Minggu** sebagai hari pertama (`SU MO …`), jadi itu yang saya pakai. "Deadline Minggu Ini" di Reminder Hub didefinisikan sebagai **rolling 7 hari** (hari ini s/d +6), bukan Senin–Minggu. Setuju?

---

## Global Constraints

- Identifier: `com.haven.app` · productName: `Haven` · label jendela: `main` (satu-satunya jendela).
- DB aktif: `%LOCALAPPDATA%\com.haven.app\haven.db`. Dilarang di folder OneDrive/Google Drive.
- Wajib: `journal_mode=WAL`, `foreign_keys=ON`, `busy_timeout=5000`.
- Semua tabel data: `id TEXT PRIMARY KEY` (UUID v4 via `crypto.randomUUID()` yang dibungkus `newId()`), `created_at`, `updated_at`, `deleted_at` (soft delete). Timestamp = `Date.prototype.toISOString()` (UTC, ms, `Z`). Tanggal kalender = `YYYY-MM-DD` **lokal**.
- Semua query memakai **bound parameter** `$1, $2, …`. Interpolasi string hanya boleh untuk konstanta internal (SQL migrasi, whitelist nama kolom).
- `Ctrl+K` = in-app saja. `Ctrl+Alt+K` = global (Rust). `Esc` menyembunyikan jendela **hanya** jika jendela dimunculkan oleh `Ctrl+Alt+K`.
- Timer berbasis `end_ms - Date.now()`, tidak pernah mengakumulasi `setInterval`.
- Palet inti: `#f7f2e8` `#e1ddc8` `#b1c9a3` `#8fb28b` `#2C362E`. Radius 12–14px. Font Inter / Plus Jakarta Sans (self-hosted, offline).
- **Tanpa emoji di UI**. Ikon pakai `lucide-react`. Teks di atas sage memakai `#2C362E`, bukan putih.
- Custom Rust terbatas pada modul: `paths`, `runtime`, `window`, `shortcut`, `timer`, `tray`, `backup` (M1). Modul `runner`, `outlook`, `secrets` baru dibuat di M2.
- Setiap step: `npm run typecheck` + `npm run test` + `cargo test` (jika ada Rust) + `npm run tauri dev` hijau.

## Review Focus

Lima kondisi nyata yang paling mungkin bermasalah. Masing-masing sudah punya tes/DoD di step pemiliknya:

1. **Pergantian tengah malam saat app hidup di tray berhari-hari.** "Hari ini" harus ikut berganti: MIT, Overdue, habit, dan Catatan Hari Ini ter-refresh tanpa restart. → `useToday` (Step 1.1a).
2. **Timer habis saat jendela tersembunyi, laptop sleep, atau app ditutup paksa.** Toast harus muncul tepat sekali, sesi tercatat sekali, dan sesi dipulihkan setelah restart. → Step 1.3a (idempotensi `sessionId` + hidrasi `timer.state`).
3. **`Ctrl+Alt+K` sudah dipakai aplikasi lain.** App tetap jalan dan Diagnostik menampilkan "Shortcut global gagal didaftarkan". → Step 1.2a.
4. **Folder backup hilang/offline atau backup dijalankan 2x sehari.** Tidak boleh crash maupun meninggalkan file setengah jadi. Pakai tmp + rename, dan ikon `[☁]` menampilkan titik peringatan. → Step 1.5d.
5. **Input tepi:** judul kosong/spasi, judul >500 karakter, event `end ≤ start`, tanda kutip/apostrof, MIT ke-4, dan URL rapat non-http. → validasi + `CHECK` SQL (Step 0.3, 1.1b, 1.2b).

---

## 1. Pre-Flight Checklist (Windows)

**Status mesin saat ini (sudah dicek):** Node `v26.13.1`, npm `11.20.0`, Git `2.45.0`, WebView2 `158.0.4370.61` sudah terpasang. **Rust/Cargo belum ada, MSVC Build Tools belum ada.**

### 1.1 Set lokasi Rust di luar C: (jalankan SEBELUM install rustup)
```powershell
$RUST_ROOT = "E:\dev\rust"   # ganti D:\dev\rust jika memilih D (Open Question #1)
New-Item -ItemType Directory -Force "$RUST_ROOT\.cargo","$RUST_ROOT\.rustup" | Out-Null
[Environment]::SetEnvironmentVariable("CARGO_HOME",  "$RUST_ROOT\.cargo",  "User")
[Environment]::SetEnvironmentVariable("RUSTUP_HOME", "$RUST_ROOT\.rustup", "User")
$p = [Environment]::GetEnvironmentVariable("Path","User")
if ($p -notlike "*$RUST_ROOT\.cargo\bin*") { [Environment]::SetEnvironmentVariable("Path","$p;$RUST_ROOT\.cargo\bin","User") }
# Opsional: cache npm ke E:
npm config set cache "E:\dev\npm-cache"
```
Setelah itu **tutup semua terminal/IDE**, lalu buka ulang.

### 1.2 MSVC Build Tools 2022 (workload C++)
```powershell
winget install --id Microsoft.VisualStudio.2022.BuildTools -e --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended --installPath E:\dev\VSBuildTools"
```
> [!NOTE]
> `--installPath` memindahkan sebagian besar file ke E:. Windows SDK dan komponen *shared* tetap memakan ±2–3 GB di C:. Pastikan C: masih punya sisa ≥ 5 GB.

### 1.3 Rust (toolchain MSVC)
```powershell
winget install --id Rustlang.Rustup -e
rustup default stable-x86_64-pc-windows-msvc
```

### 1.4 Verifikasi (terminal baru)
```powershell
rustc --version; cargo --version
echo $env:CARGO_HOME; echo $env:RUSTUP_HOME          # harus di E:\dev\rust\...
& "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe" -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath   # harus mengembalikan path
node -v; npm -v
```
Lulus jika semua perintah mengembalikan nilai dan tidak ada yang mengarah ke `C:\Users\...\.cargo`.

### 1.5 Jadwal pemasangan paket (dipasang di step yang pertama kali membutuhkannya, supaya bundle tetap ramping)

| Step | npm (`dependencies`) | npm (`devDependencies`) | Cargo (`src-tauri/Cargo.toml`) |
|---|---|---|---|
| 0.1 | *(template)* `react` `react-dom` `@tauri-apps/api` `@tauri-apps/plugin-opener` · `lucide-react` `clsx` `@fontsource-variable/inter` `@fontsource-variable/plus-jakarta-sans` | *(template)* `@tauri-apps/cli` `vite` `@vitejs/plugin-react` `typescript` · `tailwindcss` `@tailwindcss/vite` `vitest` | *(template)* `tauri` `tauri-build` `tauri-plugin-opener` `serde` `serde_json` |
| 0.2 | `zustand` `sonner` | – | – |
| 0.3 | `@tauri-apps/plugin-sql` `@tanstack/react-query` `@radix-ui/react-dialog` | – | `tauri-plugin-sql = { version = "2", features = ["sqlite"] }` |
| 1.1a | `date-fns` | – | – |
| 1.2a | – | – | `tauri-plugin-global-shortcut = "2"` (target `cfg(not(any(target_os="android",target_os="ios")))`) |
| 1.3a | `@radix-ui/react-popover` | – | `tauri-plugin-notification = "2"` |
| 1.3b | – | – | `tauri = { features = ["tray-icon"] }` · `tauri-plugin-single-instance = "2"` |
| 1.5d | `@tauri-apps/plugin-dialog` `@tauri-apps/plugin-fs` | – | `tauri-plugin-dialog = "2"` `tauri-plugin-fs = "2"` `sqlx = { version = "0.8", default-features = false, features = ["sqlite","runtime-tokio"] }` |
| M2 | – | – | `tauri-plugin-http = "2"` · `keyring = "3"` (2.3) |
| M3 | `recharts` | – | – |

> [!CAUTION]
> Versi `sqlx` di Step 1.5d **wajib sama mayor-minornya** dengan versi yang dipakai `tauri-plugin-sql`. Kalau berbeda, akan ada dua `libsqlite3-sys` dan Cargo menolak dua crate yang me-`links = "sqlite3"`. Cek dengan `cargo tree -i libsqlite3-sys --manifest-path src-tauri/Cargo.toml`, hasilnya harus satu versi.

---

## 2. Arsitektur & Struktur Direktori Final (akhir M1)

```mermaid
flowchart LR
  subgraph WebView2["WebView2 — React/TS"]
    UI["features/* + components/*"] --> Q["TanStack Query (server-state)"]
    UI --> Z["Zustand: uiStore, timerStore"]
    Q --> R["db/repos/*"]
    R --> SQLJS["@tauri-apps/plugin-sql"]
  end
  subgraph Rust["src-tauri — Thin Rust"]
    P["paths/runtime"]; T["timer ticker"]; TR["tray + window"]; S["global shortcut"]; B["backup (sqlx VACUUM INTO)"]
    PLG["tauri-plugin-sql (sqlx pool)"]
  end
  SQLJS --> PLG --> DB[("%LOCALAPPDATA%\\com.haven.app\\haven.db (WAL)")]
  B --> DB
  B --> BK[("Folder backup pilihan user — rotasi 7 file")]
  T -- "timer://finished" --> Z
  TR -- "tray://toggle-timer" --> Z
  S -- "quick-capture://summon" --> Z
  Z -- "invoke timer_sync" --> T
```

```text
e:\02_workspace\dashboard\
├─ blueprint_dashboard_produktivitas.md      (SSOT — jangan diubah)
├─ tech_spec.md                              (SSOT — jangan diubah)
├─ plan_m0_m1.md                             (dokumen ini)
├─ index.html · package.json · tsconfig.json · tsconfig.node.json · vite.config.ts · vitest.config.ts · .gitignore
├─ src/
│  ├─ main.tsx                     # mount React, import font + styles
│  ├─ App.tsx                      # QueryClientProvider + DbGate + AppShell + Toaster
│  ├─ styles/index.css             # @import "tailwindcss"; @theme tokens; base; .home-grid
│  ├─ app/
│  │  ├─ AppShell.tsx              # TopBar + tab outlet (lazy)
│  │  ├─ tabs.ts                   # TAB registry (kontrak M3)
│  │  ├─ DbGate.tsx                # init DB → splash / error screen
│  │  └─ queryClient.ts            # QueryClient + queryKeys + invalidate helpers
│  ├─ components/
│  │  ├─ ui/  Button.tsx IconButton.tsx Card.tsx Badge.tsx Dialog.tsx Popover.tsx
│  │  │       RoundCheckbox.tsx DotRating.tsx ProgressDots.tsx Collapsible.tsx
│  │  │       TextField.tsx EmptyState.tsx SectionHeader.tsx
│  │  └─ layout/ TopBar.tsx TabNav.tsx HomeGrid.tsx PlaceholderTab.tsx NotificationBell.tsx SyncButton.tsx
│  ├─ features/
│  │  ├─ home/HomePage.tsx         # komposisi 3 kolom
│  │  ├─ calendar/ MiniCalendar.tsx AgendaList.tsx AgendaItem.tsx EventDialog.tsx useEvents.ts
│  │  ├─ tasks/ QuickCaptureBar.tsx useCaptureShortcuts.ts TodayTasksPanel.tsx MitList.tsx
│  │  │         SupportingTasks.tsx InboxTasks.tsx TaskRow.tsx TaskDialog.tsx useTasks.ts
│  │  ├─ timer/ TimerPill.tsx StartTimerPopover.tsx useTimerBridge.ts chime.ts
│  │  ├─ projects/ ProjectsPanel.tsx ProjectCard.tsx ProjectDialog.tsx useProjects.ts
│  │  ├─ notes/TodayNoteCard.tsx
│  │  ├─ reminders/ ReminderHub.tsx useReminders.ts
│  │  ├─ habits/ HabitTodayCard.tsx HabitRow.tsx HabitManagerDialog.tsx useHabits.ts
│  │  ├─ review/ EveningCalibrationCard.tsx CloseDayDialog.tsx useReview.ts
│  │  ├─ sync/ SyncHubPopover.tsx backupService.ts exportJson.ts useAutoBackup.ts
│  │  └─ settings/ SettingsDialog.tsx sections.ts DiagnosticsSection.tsx TimerSection.tsx BackupSection.tsx
│  ├─ integrations/                # KONTRAK M2 (stub di M1)
│  │  ├─ calendar/CalendarProvider.ts
│  │  ├─ email/EmailProvider.ts
│  │  └─ syncRegistry.ts
│  ├─ db/
│  │  ├─ client.ts                 # getDb(), initDb()
│  │  ├─ migrate.ts                # runner schema_migrations
│  │  ├─ migrations/001_init.sql
│  │  ├─ migrations/index.ts       # [{version, name, sql}] via ?raw
│  │  ├─ id.ts                     # newId()
│  │  └─ repos/ settingsRepo.ts eventsRepo.ts tasksRepo.ts projectsRepo.ts focusRepo.ts
│  │           habitsRepo.ts reviewsRepo.ts remindersRepo.ts exportRepo.ts
│  ├─ stores/ uiStore.ts timerStore.ts
│  ├─ hooks/ useToday.ts useTauriEvent.ts useDebouncedCallback.ts
│  ├─ lib/                         # logika murni + unit test Vitest
│  │  ├─ cn.ts dates.ts(+test) hijri.ts(+test) monthGrid.ts(+test) eventBar.ts(+test)
│  │  ├─ taskBuckets.ts(+test) timerMath.ts(+test) projectMath.ts(+test)
│  │  ├─ habitMath.ts(+test) syncIndicator.ts(+test) validation.ts(+test)
│  └─ types/ domain.ts ipc.ts integrations.ts
└─ src-tauri/
   ├─ Cargo.toml · build.rs · tauri.conf.json
   ├─ capabilities/default.json
   ├─ icons/ (template; ikon Tunas di M3)
   └─ src/
      ├─ main.rs       # template: haven_lib::run()
      ├─ lib.rs        # Builder: plugins, manage, setup, window event, invoke_handler
      ├─ paths.rs      # (0.3)  ensure_data_dir, db_path, get_app_paths
      ├─ runtime.rs    # (1.2a) RuntimeStatus + get_runtime_status
      ├─ window.rs     # (1.2a) show_main(); (1.3b) on_window_event close-to-tray
      ├─ shortcut.rs   # (1.2a) Ctrl+Alt+K
      ├─ timer.rs      # (1.3a) TimerState, timer_sync, ticker, tooltip_text (+tests)
      ├─ tray.rs       # (1.3b) build tray, menu, update_tray()
      └─ backup.rs     # (1.5d) backup_database, select_files_to_delete (+tests); (M3) restore_database
```

**Aturan arsitektur:**
- `lib/` murni (tanpa import Tauri/React) dan wajib punya test.
- `db/repos/` adalah satu-satunya tempat SQL. Komponen tidak boleh memanggil `getDb()` langsung.
- `features/*/use*.ts` membungkus repo dengan `useQuery`/`useMutation` dan memanggil helper `invalidate.*` setelah mutasi.
- Zustand hanya untuk state UI dan timer. Data DB selalu lewat TanStack Query.

---

## 3. Design System & Tokens — *Warm Organic Minimalism*

### 3.1 `src/styles/index.css` (Tailwind v4 `@theme`)
```css
@import "tailwindcss";

@theme {
  /* Palet inti (blueprint §2.A) */
  --color-cream: #f7f2e8;      /* kanvas + permukaan kartu */
  --color-sand: #e1ddc8;       /* panel sekunder, divider, Catatan Hari Ini, tanggal non-aktif */
  --color-sage-soft: #b1c9a3;  /* highlight lembut, lencana kategori, habit terisi, aksi sekunder */
  --color-sage: #8fb28b;       /* Primary CTA, tab aktif, tanggal terpilih, progress bar */
  --color-forest: #2C362E;     /* teks utama, judul, KPI, ikon aktif */

  /* Turunan & semantik (TAMBAHAN — butuh persetujuan) */
  --color-forest-muted: color-mix(in srgb, #2C362E 68%, #f7f2e8); /* metadata/sub-teks */
  --color-sand-strong: color-mix(in srgb, #e1ddc8 70%, #2C362E 8%);
  --color-warn: #c79a4e;        /* Berisiko, Deadline dekat */
  --color-warn-soft: #efe0bf;
  --color-danger: #b4644c;      /* Terhambat, Overdue (terakota redup) */
  --color-danger-soft: #efd5c9;
  --color-event-personal: #8c9a93; /* agenda Google: abu-zaitun redup */

  --font-sans: "Inter Variable", system-ui, "Segoe UI", sans-serif;
  --font-display: "Plus Jakarta Sans Variable", "Inter Variable", system-ui, sans-serif;

  --text-xs: 12px; --text-sm: 13px; --text-base: 14px; --text-md: 16px;
  --text-lg: 18px; --text-xl: 22px; --text-kpi: 28px;

  --radius-control: 12px;  /* input, tombol, pill item */
  --radius-card: 14px;     /* kartu & panel */
  --shadow-card: 0 1px 2px rgb(44 54 46 / 0.04), 0 4px 14px rgb(44 54 46 / 0.05);
  --ease-soft: cubic-bezier(.2,.8,.2,1);
}

:root { --topbar-h: 56px; color-scheme: light; }
html, body, #root { height: 100%; }
body { @apply bg-cream text-forest font-sans text-base antialiased; }
h1,h2,h3,.font-display { font-family: var(--font-display); }
:focus-visible { outline: 2px solid var(--color-forest); outline-offset: 2px; border-radius: 6px; }
```

### 3.2 Pemetaan komponen → token
| Elemen | Kelas/token |
|---|---|
| Kartu (`Card`) | `bg-cream border border-sand rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-4` |
| Panel kolom samping (container) | transparan di atas `bg-cream`, dipisah `border-sand` 1px |
| Kartu *Catatan Hari Ini* | `bg-sand` |
| Primary CTA (`Button variant="primary"`) | `bg-sage text-forest hover:bg-sage/90 rounded-[var(--radius-control)] h-9 px-3 font-medium` |
| Secondary (`variant="soft"`) | `bg-sage-soft/60 text-forest` |
| Ghost / IconButton | `hover:bg-sand/60 text-forest-muted hover:text-forest` |
| Tab aktif Top Bar | `bg-sage text-forest rounded-full px-3 h-8` · tab non-aktif: `text-forest-muted hover:bg-sand/60` |
| Lencana kategori `Kerja`/`Pribadi` | `bg-sage-soft/70 text-forest text-xs rounded-full px-2` |
| Importance `High`/`Med`/`Low` | `bg-sage` / `bg-sand` / `border border-sand` (semua teks forest) |
| Health `Aman`/`Berisiko`/`Terhambat` | `bg-sage-soft` / `bg-warn-soft` / `bg-danger-soft` + titik `sage`/`warn`/`danger` |
| Overdue | teks `text-danger` + lencana `bg-danger-soft` |
| Tanggal terpilih kalender | `bg-sage text-forest font-semibold rounded-[10px]` · hari ini (tidak terpilih): `ring-1 ring-sage` · luar bulan: `text-forest-muted/50` |
| Batang agenda | lokal: `bg-sage-soft` · Outlook confirmed: `bg-sage` · tentative: `repeating-linear-gradient(135deg, var(--color-sage) 0 3px, transparent 3px 6px)` · Google: `bg-event-personal` · declined: judul `line-through text-forest-muted` |
| Progress | `ProgressDots` 10 titik (`bg-sage` / `bg-sand`) + `%` |
| Habit terisi | `RoundCheckbox` checked = `bg-sage-soft border-sage` |

**Aturan aksesibilitas:** teks putih tidak dipakai di atas sage. Semua target klik ≥ 32×32 px. Ikon-only button wajib `aria-label`. Kontras `forest-muted` di atas `cream` dan `sand` **diukur** dengan gate `ux-ui-gates` (contrast) di Step 0.1, bukan diasumsikan. Jika gagal AA, campuran `68%` dinaikkan.

### 3.3 Grid 24% – 52% – 24% & Focus Mode
```css
.home-grid {
  display: grid; height: calc(100vh - var(--topbar-h));
  grid-template-columns: minmax(0,24fr) minmax(0,52fr) minmax(0,24fr);
  transition: grid-template-columns 280ms var(--ease-soft);
}
.home-grid[data-focus="true"] { grid-template-columns: minmax(0,0fr) minmax(0,1fr) minmax(0,0fr); }
.home-side   { overflow-y: auto; padding: 16px; transition: opacity 180ms, visibility 180ms; }
.home-center { overflow-y: auto; padding: 16px 20px; border-inline: 1px solid var(--color-sand); }
.home-grid[data-focus="true"] .home-side { opacity: 0; visibility: hidden; pointer-events: none; }
.home-grid[data-focus="true"] .home-center { border-inline-color: transparent; }
.home-center-inner { margin-inline: auto; max-width: 100%; }
.home-grid[data-focus="true"] .home-center-inner { max-width: 880px; }
@media (prefers-reduced-motion: reduce) { .home-grid, .home-side { transition: none; } }
```
- Jendela: default 1440×900, **min 1200×720**, sehingga kolom samping selalu ≥ ±288 px.
- Setiap kolom scroll independen. Top bar `h-[56px]` sticky dan tidak ikut scroll.
- Focus Mode hanya berlaku di tab Home. Tab lain dirender full-width tanpa grid.

---

## 4. Skema Database SQLite Final — `src/db/migrations/001_init.sql`

Turunan langsung dari `tech_spec.md` §5.B. Perubahannya: urutan tabel disesuaikan dengan FK, ada `CHECK` panjang judul, kolom `daily_reviews.closed_at`, dan indeks/unique tambahan untuk M2. **File ini tidak boleh diedit setelah pernah dijalankan.** Perubahan berikutnya masuk `002_*.sql`.

```sql
-- 001_init.sql — Haven initial schema (dibungkus BEGIN/COMMIT oleh migrate.ts)

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
  category TEXT NOT NULL CHECK (category IN ('Kerja','Pribadi')),
  lifecycle_status TEXT NOT NULL DEFAULT 'Aktif' CHECK (lifecycle_status IN ('Ide','Aktif','Ditunda','Selesai')),
  health_status TEXT NOT NULL DEFAULT 'Aman' CHECK (health_status IN ('Aman','Berisiko','Terhambat')),
  blocker_note TEXT,
  deadline TEXT,                         -- YYYY-MM-DD lokal
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS email_digests (           -- cache M2 (kosong di M1)
  id TEXT PRIMARY KEY,
  entry_id TEXT NOT NULL UNIQUE,                     -- Outlook EntryID
  conversation_id TEXT,
  thread_count INTEGER NOT NULL DEFAULT 1,
  sender_name TEXT NOT NULL,
  sender_email TEXT,
  subject TEXT NOT NULL,
  received_at TEXT NOT NULL,                         -- ISO UTC
  category TEXT NOT NULL CHECK (category IN ('Action','FYI','Schedule')),
  extractive_summary TEXT NOT NULL,
  ai_summary TEXT,
  triage_status TEXT NOT NULL DEFAULT 'pending' CHECK (triage_status IN ('pending','task_created','archived')),
  linked_project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  source_email_id TEXT REFERENCES email_digests(id) ON DELETE SET NULL,
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 500),
  priority TEXT NOT NULL DEFAULT 'Inbox' CHECK (priority IN ('MIT','Reguler','Inbox')),
  importance TEXT NOT NULL DEFAULT 'Med' CHECK (importance IN ('High','Med','Low')),
  due_date TEXT,                                     -- YYYY-MM-DD lokal
  est_minutes INTEGER NOT NULL DEFAULT 30 CHECK (est_minutes BETWEEN 0 AND 1440),
  actual_minutes INTEGER NOT NULL DEFAULT 0 CHECK (actual_minutes >= 0),
  is_done INTEGER NOT NULL DEFAULT 0 CHECK (is_done IN (0,1)),
  completed_at TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS focus_sessions (
  id TEXT PRIMARY KEY,                               -- = sessionId dari timerStore (idempoten)
  task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
  planned_minutes INTEGER NOT NULL CHECK (planned_minutes > 0),
  actual_minutes INTEGER NOT NULL CHECK (actual_minutes >= 0),
  started_at TEXT NOT NULL, ended_at TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 1 CHECK (completed IN (0,1)),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS habits (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  target_per_week INTEGER NOT NULL DEFAULT 5 CHECK (target_per_week BETWEEN 1 AND 7),
  routine_time TEXT NOT NULL DEFAULT 'Pagi' CHECK (routine_time IN ('Pagi','Siang','Malam')),
  target_metric REAL,
  unit TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS habit_logs (
  id TEXT PRIMARY KEY,
  habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  log_date TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0,1)),
  metric_value REAL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT,
  UNIQUE (habit_id, log_date)
);

CREATE TABLE IF NOT EXISTS skill_logs (               -- dipakai M3 (Tab Habits)
  id TEXT PRIMARY KEY,
  topic TEXT NOT NULL,
  source_material TEXT,
  duration_minutes INTEGER NOT NULL DEFAULT 0,
  key_takeaway TEXT,
  log_date TEXT NOT NULL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS daily_reviews (
  id TEXT PRIMARY KEY,
  review_date TEXT NOT NULL UNIQUE,
  energy_score INTEGER CHECK (energy_score BETWEEN 1 AND 5),
  focus_score INTEGER CHECK (focus_score BETWEEN 1 AND 5),
  daily_win TEXT,
  adjustment_note TEXT,
  closed_at TEXT,                                    -- TAMBAHAN: waktu "Selesaikan Hari"
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS calendar_events_cache (
  id TEXT PRIMARY KEY,
  external_uid TEXT,                                 -- UID .ics (NULL untuk local)
  source TEXT NOT NULL CHECK (source IN ('outlook','google','local')),
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 300),
  location TEXT,
  meeting_url TEXT,
  start_time TEXT NOT NULL,                          -- ISO UTC (toISOString)
  end_time TEXT NOT NULL,
  is_all_day INTEGER NOT NULL DEFAULT 0 CHECK (is_all_day IN (0,1)),
  response_status TEXT NOT NULL DEFAULT 'confirmed' CHECK (response_status IN ('confirmed','tentative','declined')),
  last_synced TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT,
  CHECK (end_time >= start_time)
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Indeks
CREATE INDEX IF NOT EXISTS idx_tasks_due_done     ON tasks(due_date, is_done)            WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_tasks_priority_due ON tasks(priority, due_date)           WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_tasks_project      ON tasks(project_id, is_done)          WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_tasks_completed    ON tasks(completed_at)                 WHERE deleted_at IS NULL AND is_done = 1;
CREATE INDEX IF NOT EXISTS idx_projects_life      ON projects(lifecycle_status, category) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_focus_started      ON focus_sessions(started_at)          WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_habit_logs_date    ON habit_logs(log_date)                WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_skill_logs_date    ON skill_logs(log_date)                WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_calendar_start     ON calendar_events_cache(start_time)   WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_calendar_external
  ON calendar_events_cache(source, external_uid, start_time) WHERE external_uid IS NOT NULL;  -- ekspansi RRULE M2
CREATE INDEX IF NOT EXISTS idx_email_received     ON email_digests(received_at DESC)     WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_email_triage       ON email_digests(category, triage_status) WHERE deleted_at IS NULL;
```

### 4.1 Migration runner (`src/db/migrate.ts`)
- `migrations/index.ts`: `export const MIGRATIONS: { version: number; name: string; sql: string }[] = [{ version: 1, name: 'init', sql: init001 }]` dengan `import init001 from './001_init.sql?raw'`. Tambahkan `/// <reference types="vite/client" />` agar `?raw` bertipe.
- Alur `runMigrations(db)`:
  1. `CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)`.
  2. `SELECT COALESCE(MAX(version),0) AS v FROM schema_migrations`.
  3. Untuk setiap migrasi dengan `version > v`, urut naik, jalankan **satu** `db.execute()` berisi `BEGIN;\n${sql}\nINSERT INTO schema_migrations(version, applied_at) VALUES (${version}, '${nowIso()}');\nCOMMIT;`.
  4. Jika gagal: coba `db.execute('ROLLBACK')` (abaikan error-nya), lalu lempar `MigrationError(version, cause)`. `DbGate` menampilkan layar error.
- **Fallback** (jika spike 0.3 membuktikan multi-statement tidak didukung plugin): pecah file per penanda `-- @stmt` dan jalankan berurutan. Karena semua DDL memakai `IF NOT EXISTS`, eksekusi ulang aman. Baris `schema_migrations` ditulis paling akhir.
- Mulai Step 1.5d: jika `v ≥ 1` dan ada migrasi pending, panggil `backup_database(<dataDir>\pre-migration, today, 3)` sebelum menjalankan migrasi.

### 4.2 PRAGMA & init (`src/db/client.ts`)
```ts
export async function initDb(): Promise<DbHealth>   // dipanggil sekali oleh DbGate
export async function getDb(): Promise<Database>    // singleton; throw jika initDb belum sukses
export interface DbHealth { dbPath: string; journalMode: string; foreignKeys: number; busyTimeout: number; schemaVersion: number }
```
Urutan `initDb`:
1. `invoke<AppPaths>('get_app_paths')`
2. `Database.load('sqlite:' + dbPath)`
3. `execute('PRAGMA journal_mode = WAL')`
4. `select` untuk `PRAGMA journal_mode` / `foreign_keys` / `busy_timeout`. Jika `journal_mode !== 'wal'`, `foreign_keys !== 1`, atau `busy_timeout < 5000`, lempar `DbConfigError`.
5. `runMigrations`
6. `seedDefaultSettings()` dengan `INSERT OR IGNORE`.

### 4.3 Backup `VACUUM INTO` & Restore
```mermaid
sequenceDiagram
  participant UI as backupService.ts
  participant RS as backup.rs (sqlx)
  participant DB as haven.db (WAL)
  participant F as Folder backup
  UI->>RS: invoke backup_database(destDir, dateStamp, keep=7)
  RS->>RS: validasi dateStamp (YYYY-MM-DD) & destDir ada
  RS->>F: hapus haven_backup_<date>.tmp.db (jika ada)
  RS->>DB: koneksi sqlx terpisah → VACUUM INTO ?1 (tmp)
  RS->>F: buka tmp → PRAGMA integrity_check == "ok"
  RS->>F: rename tmp → haven_backup_<date>.db (replace)
  RS->>F: rotasi: sisakan 7 file terbaru yang cocok pola
  RS-->>UI: { path, sizeBytes, removed[] }
  UI->>UI: simpan backup.last_at / last_status / last_path
```
- Pola nama file: `haven_backup_YYYY-MM-DD.db`. Backup yang dijalankan beberapa kali di hari yang sama akan **menimpa** file hari itu, jadi rotasi tetap 7 hari.
- Rotasi hanya menyentuh file yang namanya **persis** cocok pola. File lain di folder yang sama tidak pernah dihapus.
- Restore (M3, kontrak §5.3) wajib: `integrity_check == "ok"` + tabel `schema_migrations` ada → backup DB aktif dulu ke `<dataDir>\pre-restore\` → JS `db.close()` → salin dan ganti `haven.db`, hapus `-wal`/`-shm` → `location.reload()`.

### 4.4 Kunci `app_settings` (kontrak)
| Key | Default | Pemilik |
|---|---|---|
| `timer.default_minutes` | `"25"` | 1.3a |
| `timer.mute_chime` | `"0"` | 1.3a |
| `timer.state` | `"null"` (JSON `TimerSnapshot`) | 1.3a |
| `backup.dir` | *(tidak ada)* | 1.5d |
| `backup.keep` | `"7"` | 1.5d |
| `backup.last_at` / `backup.last_status` / `backup.last_path` | – | 1.5d (`last_status` = `ok` atau `error:<CODE>`) |
| `ics.outlook_url` / `ics.google_url` | – | M2.1 |
| `sync.<sourceId>.last_at` / `sync.<sourceId>.last_error` | – | M2 |
| `privacy.custom_sensitive_keywords` (JSON array) · `ai.mode` (`copy`/`byok`) · `ai.provider` | – | M2.3 |

---

## 5. Kontrak State, Tauri Commands & Ekstensibilitas

### 5.1 Tipe domain inti (`src/types/domain.ts`)
```ts
export type ID = string; export type IsoDateTime = string; export type LocalDate = string;
export type ProjectCategory = 'Kerja' | 'Pribadi';
export type LifecycleStatus = 'Ide' | 'Aktif' | 'Ditunda' | 'Selesai';
export type HealthStatus = 'Aman' | 'Berisiko' | 'Terhambat';
export type TaskPriority = 'MIT' | 'Reguler' | 'Inbox';
export type Importance = 'High' | 'Med' | 'Low';
export type RoutineTime = 'Pagi' | 'Siang' | 'Malam';
export type EventSource = 'outlook' | 'google' | 'local';
export type ResponseStatus = 'confirmed' | 'tentative' | 'declined';

export interface Task { id: ID; projectId: ID|null; sourceEmailId: ID|null; title: string; priority: TaskPriority;
  importance: Importance; dueDate: LocalDate|null; estMinutes: number; actualMinutes: number; isDone: boolean;
  completedAt: IsoDateTime|null; sortOrder: number; createdAt: IsoDateTime; updatedAt: IsoDateTime }
export interface TaskWithProject extends Task { projectName: string|null; projectCategory: ProjectCategory|null }
export interface TodayBuckets { mits: TaskWithProject[]; supporting: (TaskWithProject & { isOverdue: boolean })[]; inbox: TaskWithProject[] }

export interface Project { id: ID; name: string; category: ProjectCategory; lifecycleStatus: LifecycleStatus;
  healthStatus: HealthStatus; blockerNote: string|null; deadline: LocalDate|null; sortOrder: number; createdAt: IsoDateTime; updatedAt: IsoDateTime }
export interface ProjectCardData extends Project { totalTasks: number; doneTasks: number; progressPct: number;
  nextAction: Pick<Task,'id'|'title'|'dueDate'|'priority'> | null }

export interface CalendarEvent { id: ID; externalUid: string|null; source: EventSource; title: string; location: string|null;
  meetingUrl: string|null; startTime: IsoDateTime; endTime: IsoDateTime; isAllDay: boolean; responseStatus: ResponseStatus; lastSynced: IsoDateTime|null }

export interface Habit { id: ID; name: string; targetPerWeek: number; routineTime: RoutineTime; targetMetric: number|null;
  unit: string|null; sortOrder: number; isActive: boolean; createdAt: IsoDateTime }
export interface HabitToday extends Habit { completedToday: boolean; metricToday: number|null }

export interface DailyReview { id: ID; reviewDate: LocalDate; energyScore: number|null; focusScore: number|null;
  dailyWin: string|null; adjustmentNote: string|null; closedAt: IsoDateTime|null }
export interface ReminderCounts { overdue: number; dueThisWeek: number; actionEmails: number; riskyProjects: number }
```
Setiap repo punya mapper `rowToX(row)` (snake_case → camelCase; `0|1` → boolean). Tidak ada tipe snake_case yang bocor ke luar `db/`.

### 5.2 Tauri IPC — Commands & Events (`src/types/ipc.ts` ↔ Rust `serde(rename_all="camelCase")`)

| Nama | Arah | Step | Signature / Payload |
|---|---|---|---|
| `get_app_paths` | JS→Rust | 0.3 | `() -> AppPaths { dataDir: string; dbPath: string }` (sekaligus memastikan `dataDir` ada) |
| `get_runtime_status` | JS→Rust | 1.2a | `() -> RuntimeStatus { globalShortcutRegistered: boolean; globalShortcutError: string \| null }` |
| `timer_sync` | JS→Rust | 1.3a | `(payload: TimerSyncPayload) -> ()` · `TimerSyncPayload { status: 'idle'\|'running'\|'paused'; sessionId: string\|null; endMs: number\|null; remainingMs: number\|null; label: string }` |
| `backup_database` | JS→Rust | 1.5d | `(destDir: string, dateStamp: string, keep: number) -> BackupResult { path: string; sizeBytes: number; removed: string[] }` · error string: `BACKUP_DIR_NOT_FOUND` \| `INVALID_DATE` \| `VACUUM_FAILED:<msg>` \| `INTEGRITY_FAILED:<msg>` \| `IO:<msg>` |
| `quick-capture://summon` | Rust→JS | 1.2a | `()` — jendela sudah show+focus |
| `timer://finished` | Rust→JS | 1.3a | `{ sessionId: string }` — Toast sudah dimunculkan oleh Rust |
| `tray://toggle-timer` | Rust→JS | 1.3b | `()` — JS memutuskan pause/resume |
| `restore_database` | JS→Rust | **M3** | `(srcPath: string) -> RestoreResult { restoredFrom: string; preRestoreBackup: string }` · error: `INTEGRITY_FAILED` \| `NOT_HAVEN_DB` \| `IO:<msg>` |
| `check_db_integrity` | JS→Rust | **M3** | `(path: string) -> string` (hasil mentah `integrity_check`) |
| `outlook_fetch_recent` | JS→Rust | **M2.2** | `(hours: number) -> OutlookFetchResult { status: 'ok'\|'outlook_not_running'\|'error'; emails: RawEmail[]; error: string\|null }` |
| `outlook_open_item` | JS→Rust | **M2.2** | `(entryId: string) -> ()` |
| `secret_set` / `secret_get` / `secret_delete` | JS→Rust | **M2.3** | `(key, value?) -> () / string\|null / ()` via `keyring` |

Catatan:
- Argumen JS memakai camelCase (`destDir`), Tauri otomatis memetakan ke `dest_dir` di Rust.
- Command aplikasi sendiri tidak butuh entri capability (default Tauri v2 selama tidak memakai `AppManifest`).
- M2 akan menambah `src-tauri/src/runner.rs` dengan `run_hidden_powershell(script: &str, args: &[&str]) -> Result<String,String>` (`creation_flags(0x08000000)`, prefix `[Console]::OutputEncoding=[Text.Encoding]::UTF8`), cukup dengan `std::os::windows::process::CommandExt`, **tanpa crate tambahan**.

### 5.3 Capabilities (`src-tauri/capabilities/default.json`, kondisi akhir M1)
```json
{
  "$schema": "../gen/schemas/desktop-schema.json",
  "identifier": "default",
  "description": "Izin jendela utama Haven",
  "windows": ["main"],
  "permissions": [
    "core:default",
    "opener:default",
    "sql:default",
    "sql:allow-execute",
    "core:window:allow-hide",
    "core:window:allow-show",
    "core:window:allow-set-focus",
    "core:window:allow-unminimize",
    "dialog:default",
    "fs:allow-write-text-file"
  ]
}
```
| Izin | Ditambah di | Alasan |
|---|---|---|
| `core:default`, `opener:default` | 0.1 (template) | event, path, app; buka link rapat `http(s)` |
| `sql:default` + `sql:allow-execute` | 0.3 | `sql:default` = load/select/close; `execute` harus eksplisit |
| `core:window:allow-hide/show/set-focus/unminimize` | 1.2a | `Esc` → hide dari JS |
| `dialog:default` | 1.5d | pilih folder backup & lokasi Export JSON |
| `fs:allow-write-text-file` | 1.5d | tulis Export JSON. Path hasil dialog `save` otomatis masuk fs scope. Fallback jika ditolak: tambahkan scope `{"identifier":"fs:allow-write-text-file","allow":[{"path":"$HOME/**"}]}` |

Global shortcut, notification, tray, dan single-instance semuanya dipakai **dari Rust**, jadi tidak butuh izin JS (*least privilege*). M2 menambah `http:default` dengan scope URL `.ics` dan endpoint AI.

### 5.4 Store & Query (`src/stores/*`, `src/app/queryClient.ts`)
```ts
// stores/uiStore.ts
export interface UiState {
  activeTab: TabId; focusMode: boolean; settingsOpen: boolean; settingsSection: SettingsSectionId | null;
  captureFocusNonce: number; summonedByHotkey: boolean;
  setTab(id: TabId): void; toggleFocusMode(): void; openSettings(section?: SettingsSectionId): void; closeSettings(): void;
  requestCaptureFocus(source: 'ctrl-k' | 'hotkey'): void;   // nonce++ ; summonedByHotkey = source==='hotkey'; activeTab='home'
  clearSummon(): void;
}
// queryClient.ts
export const qk = {
  eventsMonth: (ym: string) => ['events','month',ym] as const,
  eventsAgenda: (from: LocalDate) => ['events','agenda',from] as const,
  tasksToday: (d: LocalDate) => ['tasks','today',d] as const,
  projectCards: (f: 'Kerja'|'Pribadi'|'Semua') => ['projects','cards',f] as const,
  projectTasks: (id: ID) => ['projects','tasks',id] as const,
  reminders: (d: LocalDate) => ['reminders',d] as const,
  habitsToday: (d: LocalDate) => ['habits','today',d] as const,
  habitConsistency: (d: LocalDate) => ['habits','consistency',d] as const,
  reviewPrevious: (d: LocalDate) => ['reviews','previous',d] as const,
  review: (d: LocalDate) => ['reviews','day',d] as const,
  setting: (key: string) => ['settings',key] as const,
  dbHealth: ['dbHealth'] as const,
};
export const invalidate = {
  tasks:    () => inv(['tasks'], ['projects'], ['reminders']),
  projects: () => inv(['projects'], ['tasks'], ['reminders']),
  events:   () => inv(['events']),
  habits:   () => inv(['habits']),
  reviews:  () => inv(['reviews']),
  settings: () => inv(['settings']),
  all:      () => queryClient.invalidateQueries(),
};
```
`QueryClient` defaults: `staleTime: Infinity`, `refetchOnWindowFocus: false`, `retry: 0`. Data lokal hanya berubah lewat mutasi aplikasi sendiri.

### 5.5 Ruang ekstensi M2 (dibuat sebagai stub di Step 1.5d, tidak dipakai UI M1 selain status)
```ts
// src/types/integrations.ts
export interface NormalizedCalendarEvent { externalUid: string; source: 'outlook'|'google'; title: string; location: string|null;
  meetingUrl: string|null; startTime: IsoDateTime; endTime: IsoDateTime; isAllDay: boolean; responseStatus: ResponseStatus }
export interface RawEmail { entryId: string; conversationId: string|null; messageClass: string; senderName: string; senderEmail: string|null;
  subject: string; receivedAt: IsoDateTime; to: string; cc: string; importance: 0|1|2; flagStatus: number;
  hasCalendarAttachment: boolean; bodyText: string /* ≤ 4000 char */ }
export type SyncSourceId = 'ics-outlook' | 'ics-google' | 'email-outlook';
export type SyncState = 'not_configured' | 'ok' | 'offline' | 'error';
export interface SyncSourceStatus { id: SyncSourceId; label: string; state: SyncState; lastSyncedAt: IsoDateTime|null; lastError: string|null }

// src/integrations/calendar/CalendarProvider.ts
export interface CalendarProvider { readonly source: 'outlook'|'google'; isConfigured(): Promise<boolean>;
  fetchEvents(range: { from: IsoDateTime; to: IsoDateTime }): Promise<NormalizedCalendarEvent[]> }
// src/integrations/email/EmailProvider.ts   (sesuai tech_spec §4.B)
export interface EmailProvider { readonly id: 'outlook-com'; fetchRecentEmails(hours: number): Promise<RawEmail[]>;
  openOriginalEmail(entryId: string): Promise<void> }
// src/integrations/syncRegistry.ts
export interface SyncSource { id: SyncSourceId; label: string; getStatus(): Promise<SyncSourceStatus>; syncNow(): Promise<SyncSourceStatus> }
export function registerSyncSource(s: SyncSource): void;
export function listSyncSources(): SyncSource[];
// M1: 3 sumber placeholder → state 'not_configured', syncNow() = no-op. M2 cukup mengganti registrasinya.
```
- **Kontrak cache M2 di `eventsRepo`:** `upsertExternalEvents(source: 'outlook'|'google', events: NormalizedCalendarEvent[], range): Promise<{ inserted: number; updated: number; removed: number }>`. Metodenya *mark-and-sweep*: event milik `source` di dalam `range` yang tidak lagi ada di feed di-soft-delete. Kunci upsert-nya `uq_calendar_external`. **UI Agenda M1 sudah merender `source`/`responseStatus` apa pun**, jadi M2 tidak menyentuh komponen.
- **Kontrak M2.2 `emailRepo`:** `upsertDigests(items)`, `listDigests(category?)`, `setTriage(id, status)`. Slot UI `features/email/EmailDigestPanel.tsx` disisipkan di `HomePage` **di antara** `TodayTasksPanel` dan `ProjectsPanel` (sudah diberi komentar placeholder di 1.4). Reminder Hub sudah menghitung `email_digests` sejak 1.5b.

### 5.6 Routing tab M3 (`src/app/tabs.ts`)
```ts
export type TabId = 'home'|'analytics'|'calendar'|'tasks'|'projects'|'habits'|'review';
export interface TabDef { id: TabId; label: string; milestone: 'M1'|'M3'; load: () => Promise<{ default: React.ComponentType }> }
export const TABS: TabDef[] = [
  { id:'home', label:'Home', milestone:'M1', load: () => import('../features/home/HomePage') },
  { id:'analytics', label:'Analytics', milestone:'M3', load: () => import('../components/layout/PlaceholderTab') },
  // calendar, tasks, projects, habits → label sama dengan nama; review → 'Daily Review'
];
```
- `AppShell` membuat `React.lazy(def.load)` sekali per tab (cache di `Map`) dan merender `<Suspense>`. M3 cukup mengganti `load` ke `features/<tab>/<Tab>Page.tsx`, tanpa menyentuh `TopBar`/`AppShell`.
- Deep-link lintas tab (M3): `uiStore.setTab(id)` + `uiStore.tabParams?: Record<string,string>`. Field ini ditambahkan saat M3 butuh, karena sifatnya *additive*.
- Settings dibuat dengan pola registry yang sama: `features/settings/sections.ts` → `SETTINGS_SECTIONS: { id: SettingsSectionId; title: string; Component: React.ComponentType }[]`. Isi M1: `diagnostics` (0.3), `timer` (1.3a), `backup` (1.5d). M2 menambah `calendar`, `email`, `privacy`.

---

## 6. Rincian Eksekusi per Micro-Step

> Format tiap step: **Tujuan & Lingkup → File → Teknis & Alur Data → Tes → DoD (uji di jendela Windows) → Commit**.
> Perintah verifikasi standar (disebut **"Gate"**): `npm run typecheck` · `npm run test` · `cargo test --manifest-path src-tauri/Cargo.toml` · `npm run tauri dev`.

---

### Step 0.1 — Scaffolding Tauri v2 + Design Tokens + Kerangka Grid 24–52–24

**Tujuan tunggal:** Proyek Tauri v2 + React + TS + Tailwind v4 berjalan, dengan token dan grid 3 kolom statis yang rapi.
- **In-scope:** scaffold, `git init`, token CSS, font self-hosted, `HomeGrid` dengan 3 panel berisi label placeholder, konfigurasi jendela, Vitest siap.
- **Out-of-scope:** Top bar (0.2), DB (0.3), state, ikon aplikasi kustom (M3).

**File:**
- `[NEW]` hasil scaffold: `package.json`, `vite.config.ts`, `tsconfig*.json`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src-tauri/**`
- `[NEW]` `src/styles/index.css` (isi §3.1 + §3.3) · `src/lib/cn.ts` · `src/components/layout/HomeGrid.tsx` · `src/components/ui/Card.tsx` · `vitest.config.ts` · `src/lib/cn.test.ts`
- `[MODIFY]` `src-tauri/tauri.conf.json` · `src-tauri/src/lib.rs` (hapus command `greet`) · `.gitignore`
- `[DELETE]` `src/App.css`, `src/assets/react.svg`, `public/vite.svg`, `public/tauri.svg` (aset demo template)

**Teknis:**
- [ ] Scaffold di subfolder lalu pindahkan ke root (agar dua file SSOT tidak tersentuh):
  ```powershell
  cd E:\02_workspace\dashboard
  git init
  npm create tauri-app@latest haven -- --template react-ts --manager npm --identifier com.haven.app --yes
  Get-ChildItem -Force .\haven | Move-Item -Destination . ; Remove-Item .\haven
  npm install
  npm install lucide-react clsx @fontsource-variable/inter @fontsource-variable/plus-jakarta-sans
  npm install -D tailwindcss @tailwindcss/vite vitest
  ```
  Jika flag `--identifier`/`--yes` ditolak versi CTA, jalankan tanpa flag dan jawab prompt: nama `haven`, identifier `com.haven.app`, TypeScript/JavaScript → `npm` → `React` → `TypeScript`.
- [ ] `vite.config.ts`: tambah `tailwindcss()` dari `@tailwindcss/vite` di `plugins`. Konfigurasi template lainnya (port 1420, `clearScreen:false`, ignore `src-tauri`) dipertahankan.
- [ ] `tauri.conf.json`: `productName: "Haven"`, `identifier: "com.haven.app"`, `app.windows[0]` = `{ "label":"main", "title":"Haven", "width":1440, "height":900, "minWidth":1200, "minHeight":720, "center":true, "backgroundColor":"#f7f2e8" }`.
- [ ] `main.tsx`: `import '@fontsource-variable/inter'; import '@fontsource-variable/plus-jakarta-sans'; import './styles/index.css';`
- [ ] `HomeGrid.tsx`: `export function HomeGrid(props: { left: ReactNode; center: ReactNode; right: ReactNode; focus: boolean })`. Merender `<div className="home-grid" data-focus={focus}>` dengan 3 `<section>`: `home-side` (aria-label "Kalender & Agenda"), `home-center` > `home-center-inner` ("Area Fokus Utama"), `home-side` ("Hub, Habit & Review").
- [ ] `App.tsx` sementara: `<HomeGrid focus={false} left={<Card>Kalender</Card>} …/>`. Tinggi viewport memakai `--topbar-h: 0px` dulu (diubah di 0.2).
- [ ] `package.json` scripts: `"typecheck": "tsc --noEmit"`, `"test": "vitest run"`. `vitest.config.ts`: `test: { environment: 'node', env: { TZ: 'Asia/Makassar' } }`.
- [ ] `cn.ts`: `export const cn = (...a: ClassValue[]) => clsx(a)`. Test minimal `cn('a', false && 'b') === 'a'` agar runner tervalidasi.
- [ ] Ukur kontras token dengan MCP `ux-ui-gates` (`run_gate` contrast) untuk pasangan `forest/cream`, `forest-muted/cream`, `forest-muted/sand`, `forest/sage`. Catat hasil **terukur** di commit message body. Jika ada yang < 4.5:1 untuk teks kecil, sesuaikan campuran `forest-muted`.

**DoD (uji di Windows):**
- [ ] `npm run tauri dev` membuka jendela "Haven" 1440×900, latar krem tanpa kilatan putih.
- [ ] Tampak 3 kolom dengan proporsi 24/52/24 (cek DevTools `Ctrl+Shift+I` → lebar kolom kiri ≈ 0,24 × lebar jendela) dan divider tipis sand di kiri-kanan kolom tengah.
- [ ] Font Inter terpakai (DevTools → Computed → `font-family` → *Rendered Fonts: Inter Variable*), dan tetap tampil saat offline.
- [ ] Jendela tidak bisa dikecilkan di bawah 1200×720.
- [ ] Gate hijau (`cargo test` lolos tanpa test).

**Commit:** `chore(scaffold): init Tauri v2 + React TS + Tailwind v4 with warm-organic tokens and 24/52/24 grid`

---

### Step 0.2 — Global Top Bar Haven

**Tujuan tunggal:** Top bar permanen dengan navigasi tab (registry), Focus Mode berfungsi, dan utilitas placeholder.
- **In-scope:** `TopBar`, `TabNav`, `tabs.ts`, `AppShell`, `PlaceholderTab`, `uiStore` (`activeTab`, `focusMode`), transisi Focus Mode, placeholder `TimerPill` (`25:00`), `NotificationBell`, `SyncButton`, tombol Settings (belum membuka apa pun), `Toaster` sonner.
- **Out-of-scope:** timer hidup (1.3a), popover sync (1.5d), dialog settings (0.3), badge notifikasi nyata (1.5b).

**File:**
- `[NEW]` `src/stores/uiStore.ts` (subset dari §5.4: `activeTab`, `focusMode`, `setTab`, `toggleFocusMode`) · `src/app/tabs.ts` · `src/app/AppShell.tsx` · `src/components/layout/TopBar.tsx` · `TabNav.tsx` · `PlaceholderTab.tsx` · `NotificationBell.tsx` · `SyncButton.tsx` · `src/components/ui/IconButton.tsx` · `Button.tsx` · `src/features/timer/TimerPill.tsx` · `src/features/home/HomePage.tsx`
- `[MODIFY]` `src/App.tsx` (render `AppShell` + `<Toaster position="bottom-right" />`) · `src/styles/index.css` (`--topbar-h: 56px`)
- `npm install zustand sonner`

**Teknis:**
- [ ] `TopBar` (h-56px, `border-b border-sand`, `px-4`, flex). Kiri: logo **Tunas** = lingkaran 28px `bg-sage` berisi ikon `Sprout` (forest, 16px) + teks `HAVEN` (`font-display font-semibold tracking-[0.14em] text-sm`). Tengah: `TabNav`. Kanan (gap-1.5): `TimerPill` · tombol Focus Mode (`Eye`/`EyeOff`, `aria-pressed`, label "Focus Mode") · `NotificationBell` (`Bell`, badge disembunyikan bila 0) · `SyncButton` (`Cloud`) · Settings (`Settings`).
- [ ] `TabNav`: `role="tablist"`. Setiap item `role="tab"`, `aria-selected`, diambil dari `TABS`. Navigasi panah kiri/kanan antar-tab (roving tabindex).
- [ ] `AppShell`: memanggil `TopBar`, lalu outlet `Suspense` → komponen lazy dari `TABS[activeTab]`. `HomePage` merender `HomeGrid focus={focusMode}` dengan isi placeholder dari 0.1.
- [ ] `PlaceholderTab`: `EmptyState` "Tab ini dibangun di Milestone 3", dengan judul diambil dari tab aktif.
- [ ] Focus Mode: `uiStore.toggleFocusMode()`. Hanya mengubah `data-focus` di `HomeGrid` (CSS §3.3). Tombol dinonaktifkan (`disabled` + tooltip) bila tab ≠ `home`.
- [ ] `TimerPill` statis: pill `rounded-full bg-sand/70 h-8 px-3` berisi ikon `Timer` + `25:00` (`tabular-nums`). Klik belum melakukan apa pun.

**DoD:**
- [ ] Logo + judul tampil kiri. 7 tab tampil dengan urutan `Home, Analytics, Calendar, Tasks, Projects, Habits, Daily Review`. Tab aktif berlatar sage.
- [ ] Klik `Analytics` → placeholder M3 full-width. Klik `Home` → grid kembali.
- [ ] Klik Focus Mode → kolom kiri & kanan memudar dan kolom tengah melebar halus (±280 ms), konten tengah dibatasi 880 px dan berada di tengah. Klik lagi → kembali 24/52/24.
- [ ] Pill `25:00`, ikon lonceng, awan, dan gear tampil rata kanan. `Tab` keyboard melewati semua kontrol dengan focus ring forest terlihat.
- [ ] Gate hijau.

**Commit:** `feat(shell): add global top bar with tab registry, focus mode transition and utility placeholders`

---

### Step 0.3 — SQLite Core & Migration Runner

**Tujuan tunggal:** DB di `%LOCALAPPDATA%` dengan PRAGMA tervalidasi, 10 tabel + indeks via `schema_migrations`, repo `settings`, dan layar diagnostik.
- **In-scope:** plugin SQL (Rust+JS), `paths.rs` + `get_app_paths`, `client.ts`, `migrate.ts`, `001_init.sql`, `id.ts`, `lib/dates.ts`, `settingsRepo`, `DbGate`, `queryClient`, `SettingsDialog` + `DiagnosticsSection`, `Dialog` UI.
- **Out-of-scope:** repo entitas lain (dibuat di step pemiliknya), backup (1.5d).

**File:**
- `[MODIFY]` `src-tauri/Cargo.toml` (+`tauri-plugin-sql` fitur `sqlite`) · `src-tauri/src/lib.rs` · `src-tauri/capabilities/default.json` (+`sql:default`, `sql:allow-execute`) · `src/App.tsx` · `src/components/layout/TopBar.tsx` (gear → `openSettings()`) · `src/stores/uiStore.ts` (+`settingsOpen`, `settingsSection`, `openSettings`, `closeSettings`)
- `[NEW]` `src-tauri/src/paths.rs` · `src/db/client.ts` · `src/db/migrate.ts` · `src/db/migrations/001_init.sql` (isi §4) · `src/db/migrations/index.ts` · `src/db/id.ts` · `src/db/repos/settingsRepo.ts` · `src/lib/dates.ts` · `src/lib/dates.test.ts` · `src/app/DbGate.tsx` · `src/app/queryClient.ts` · `src/components/ui/Dialog.tsx` · `src/features/settings/SettingsDialog.tsx` · `sections.ts` · `DiagnosticsSection.tsx` · `src/types/domain.ts` (§5.1) · `src/types/ipc.ts`
- `npm install @tauri-apps/plugin-sql @tanstack/react-query @radix-ui/react-dialog` · `cargo add tauri-plugin-sql --features sqlite --manifest-path src-tauri/Cargo.toml`

**Teknis:**
- [ ] **Spike pertama (10 menit, sebelum yang lain):** `Database.load('sqlite:' + dbPath)` dengan path absolut `C:\Users\…\AppData\Local\com.haven.app\haven.db`, lalu jalankan multi-statement `BEGIN; CREATE TABLE t(x); INSERT INTO t VALUES(1); COMMIT;` dalam satu `execute`.
  - Lulus jika file muncul di `%LOCALAPPDATA%\com.haven.app\` dan `SELECT * FROM t` = 1 baris. Setelah itu hapus file uji.
  - Fallback path: coba versi slash maju (`C:/Users/...`). Jika tetap gagal, **berhenti dan laporkan** sebelum memakai `%APPDATA%`.
  - Fallback multi-statement: §4.1.
- [ ] `paths.rs`:
  ```rust
  pub const DB_FILENAME: &str = "haven.db";
  pub fn data_dir(app: &AppHandle) -> Result<PathBuf, String>   // app.path().app_local_data_dir() + create_dir_all
  pub fn db_path(app: &AppHandle) -> Result<PathBuf, String>    // data_dir().join(DB_FILENAME)
  #[derive(Serialize)] #[serde(rename_all="camelCase")] pub struct AppPaths { data_dir: String, db_path: String }
  #[tauri::command] pub fn get_app_paths(app: AppHandle) -> Result<AppPaths, String>
  ```
- [ ] `lib.rs`: `.plugin(tauri_plugin_sql::Builder::default().build())` (**tanpa** `add_migrations`, karena migrasi dijalankan di TS), `.setup(|app| { paths::data_dir(app.handle())?; Ok(()) })`, `invoke_handler![paths::get_app_paths]`.
- [ ] `id.ts`: `export const newId = (): string => crypto.randomUUID();`
- [ ] `dates.ts` (murni):
  `toLocalDate(d: Date): LocalDate` · `todayLocal(now = new Date()): LocalDate` · `addDays(ld: LocalDate, n: number): LocalDate` · `parseLocalDate(ld): Date` (jam 00:00 lokal) · `localDayBoundsUtc(ld): { startUtc: IsoDateTime; endUtc: IsoDateTime }` · `nowIso(): IsoDateTime` · `formatLongId(ld): string` (contoh `Rabu, 9 Desember 2026` via `Intl` `id-ID`).
- [ ] `client.ts` / `migrate.ts` mengikuti §4.1–4.2. `seedDefaultSettings()` menulis `timer.default_minutes=25`, `timer.mute_chime=0`, `timer.state=null`, `backup.keep=7` dengan `INSERT OR IGNORE`.
- [ ] `settingsRepo.ts`: `getSetting(key): Promise<string|null>` · `setSetting(key, value: string): Promise<void>` (upsert `ON CONFLICT(key) DO UPDATE`) · `getJson<T>(key, fallback: T): Promise<T>` · `setJson(key, v: unknown)`.
- [ ] `DbGate.tsx`: memanggil `initDb()` sekali (guard `useRef` agar aman di StrictMode).
  - *Loading:* splash krem berisi logo + "Menyiapkan data…".
  - *Error:* kartu berisi pesan, `dbPath`, tombol **Salin detail** (clipboard) dan **Coba lagi** (`location.reload()`).
  - *Sukses:* menyimpan `DbHealth` ke query cache `qk.dbHealth`, lalu render children.
- [ ] `SettingsDialog`: Radix Dialog (lebar 640px) dengan navigasi kiri dari `SETTINGS_SECTIONS`. Section `diagnostics` menampilkan: Lokasi DB, Versi skema, `journal_mode`, `foreign_keys`, `busy_timeout`, serta tombol **Buka folder data** (`openPath(dataDir)` via `@tauri-apps/plugin-opener`, sudah ada di template).
- [ ] App tree: `QueryClientProvider` > `DbGate` > `AppShell` + `SettingsDialog` + `Toaster`.

**Tes (`dates.test.ts`, TZ `Asia/Makassar`):**
- `todayLocal(new Date('2026-12-09T16:30:00Z')) === '2026-12-10'` (00:30 WITA)
- `localDayBoundsUtc('2026-12-10')` → `{ startUtc: '2026-12-09T16:00:00.000Z', endUtc: '2026-12-10T16:00:00.000Z' }`
- `addDays('2026-12-31', 1) === '2027-01-01'`
- `formatLongId('2026-12-09') === 'Rabu, 9 Desember 2026'`

**DoD:**
- [ ] Saat pertama kali dijalankan, splash muncul sebentar lalu Home tampil.
- [ ] `explorer %LOCALAPPDATA%\com.haven.app` berisi `haven.db`, `haven.db-wal`, `haven.db-shm`.
- [ ] Settings (gear) → Diagnostik menampilkan `journal_mode: wal`, `foreign_keys: 1`, `busy_timeout: 5000`, `Versi skema: 1`, dan path di `AppData\Local` (bukan `Roaming`/OneDrive).
- [ ] Buka DB dengan DB Browser for SQLite (opsional) → 11 tabel (`schema_migrations` + 10 tabel), indeks `idx_*`/`uq_calendar_external` ada, `app_settings` berisi 4 baris default.
- [ ] Restart app → tidak ada migrasi ulang (`schema_migrations` tetap 1 baris).
- [ ] Simulasi error: ganti sementara satu baris SQL jadi tidak valid pada salinan DB baru → layar error tampil dengan tombol Salin detail (kembalikan setelahnya).
- [ ] Gate hijau.

**Commit:** `feat(db): wire tauri-plugin-sql to LOCALAPPDATA with WAL pragmas, schema_migrations runner and 001_init schema`

---

### Step 1.1a — Panel Kiri: Mini-Kalender Bulanan (+ `useToday`)

**Tujuan tunggal:** Grid bulanan interaktif dengan sorotan hari ini/terpilih, sub-label Hijriah, dan titik penanda event dari SQLite.
- **In-scope:** `monthGrid`, `hijri`, `useToday`, `eventsRepo.listEventStartsInRange`, `MiniCalendar`, state tanggal terpilih.
- **Out-of-scope:** daftar agenda & modal event (1.1b).

**File:**
- `[NEW]` `src/lib/monthGrid.ts` (+test) · `src/lib/hijri.ts` (+test) · `src/hooks/useToday.ts` · `src/db/repos/eventsRepo.ts` · `src/features/calendar/useEvents.ts` · `src/features/calendar/MiniCalendar.tsx`
- `[MODIFY]` `src/features/home/HomePage.tsx` (kolom kiri) · `src/stores/uiStore.ts` (+`selectedDate: LocalDate`, `setSelectedDate`)
- `npm install date-fns`

**Teknis:**
- [ ] `monthGrid.ts`: `buildMonthGrid(year: number, month0: number): { date: LocalDate; inMonth: boolean }[]`. Selalu 42 sel, dimulai hari **Minggu**. `WEEKDAY_LABELS_ID = ['Min','Sen','Sel','Rab','Kam','Jum','Sab']`.
- [ ] `hijri.ts`: `hijriLabel(ld: LocalDate): string` memakai `Intl.DateTimeFormat('id-ID-u-ca-islamic-umalqura', { day:'numeric', month:'long', year:'numeric' })`. Jika `resolvedOptions().calendar !== 'islamic-umalqura'`, fallback ke `-u-ca-islamic`. Akhiran ` H` dari Intl dibiarkan apa adanya.
- [ ] `useToday(): LocalDate`. State `todayLocal()`, di-*schedule* ulang dengan `setTimeout` ke tengah malam lokal berikutnya + 1 detik. Juga dicek ulang pada `visibilitychange` dan `focus` (karena timer JS bisa ter-throttle di tray). Saat tanggal berubah, panggil `invalidate.all()`, lalu set `selectedDate` ke hari baru **hanya jika** `selectedDate` sebelumnya = hari lama.
- [ ] `eventsRepo.listEventStartsInRange(fromIso, toIso): Promise<IsoDateTime[]>` → `SELECT start_time FROM calendar_events_cache WHERE deleted_at IS NULL AND start_time >= $1 AND start_time < $2`. Hook `useMonthEventDays(ym)` memetakan hasilnya ke `Set<LocalDate>` via `toLocalDate(new Date(iso))`, dengan query key `qk.eventsMonth(ym)`.
- [ ] `MiniCalendar`:
  - Header: tombol `<` / `>` (`ChevronLeft/Right`, aria-label "Bulan sebelumnya/berikutnya") dan judul `Desember 2026` (`font-display`). Klik judul = kembali ke bulan ini & pilih hari ini.
  - Grid 7 kolom, sel 32px, `role="grid"`. Sel = `button` dengan `aria-pressed` untuk terpilih dan `aria-current="date"` untuk hari ini.
  - Gaya sel mengikuti §3.2. Titik event = 4px `bg-sage` di bawah angka (`bg-forest` jika sel terpilih).
  - Di bawah grid: `hijriLabel(selectedDate)` dengan `text-xs text-forest-muted`.
  - Keyboard: panah menggeser tanggal terpilih ±1/±7 (ganti bulan otomatis), `Home` = hari ini.

**Tes:**
- `buildMonthGrid(2026, 11)`: panjang 42, `[0].date === '2026-11-29'`, `[2].date === '2026-12-01' && [2].inMonth`, `[41].date === '2027-01-09'`.
- `buildMonthGrid(2026, 1)` (Feb 2026): `[0].date === '2026-02-01'` (1 Feb 2026 jatuh di hari Minggu).
- `hijriLabel('2026-12-09')` cocok `/1448/`.

**DoD:**
- [ ] Kolom kiri atas menampilkan `Desember 2026` dengan grid 6 baris. Tanggal 9 (hari ini) tersorot sage, tanggal luar bulan pudar.
- [ ] `<` / `>` berpindah bulan tanpa lompatan tinggi layout (selalu 6 baris).
- [ ] Klik tanggal lain → sorotan pindah, sub-label Hijriah ikut berubah (mis. `… 1448 H`).
- [ ] Sisipkan event uji via SQL (`INSERT INTO calendar_events_cache … source='local'`) → titik muncul di tanggalnya setelah reload. Hapus kembali setelah uji.
- [ ] Ubah jam Windows ke 23:59, tunggu lewat tengah malam (atau sembunyikan lalu tampilkan jendela) → sorotan "hari ini" pindah tanpa restart.
- [ ] Gate hijau.

**Commit:** `feat(calendar): add month mini-calendar with hijri sub-label, event dots and midnight-aware useToday`

---

### Step 1.1b — Panel Kiri: Agenda Vertikal Lokal + Modal `+ Tambah Event`

**Tujuan tunggal:** Daftar agenda hari terpilih + 7 hari ke depan dari SQLite, dengan CRUD event lokal.
- **In-scope:** `eventBar`, `validation.eventInput`, repo create/update/delete lokal, `AgendaList`, `AgendaItem`, `EventDialog`, tombol `+ Tambah Event`, buka link rapat.
- **Out-of-scope:** `.ics` (M2), event multi-hari lintas tanggal (ditampilkan hanya di tanggal mulai).

**File:**
- `[NEW]` `src/lib/eventBar.ts` (+test) · `src/lib/validation.ts` (+test) · `src/features/calendar/AgendaList.tsx` · `AgendaItem.tsx` · `EventDialog.tsx` · `src/components/ui/TextField.tsx` · `EmptyState.tsx`
- `[MODIFY]` `src/db/repos/eventsRepo.ts` · `src/features/calendar/useEvents.ts` · `src/features/home/HomePage.tsx`

**Teknis:**
- [ ] `eventsRepo`:
  - `listEventsInRange(fromIso, toIso): Promise<CalendarEvent[]>` → `… WHERE deleted_at IS NULL AND start_time < $2 AND end_time > $1 ORDER BY is_all_day DESC, start_time`
  - `createLocalEvent(i: LocalEventInput): Promise<CalendarEvent>`
  - `updateLocalEvent(id, i: LocalEventInput)` (`WHERE id=$ AND source='local'`)
  - `softDeleteLocalEvent(id)`
  - `LocalEventInput { title; date: LocalDate; startTime: 'HH:mm'; endTime: 'HH:mm'; isAllDay; location?; meetingUrl? }`. Konversinya: `new Date(\`${date}T${startTime}\`).toISOString()`. Untuk all-day: start = 00:00 lokal, end = 00:00 lokal hari berikutnya.
  - **Stub M2** (signature + `throw new Error('M2')`): `upsertExternalEvents(...)` sesuai §5.5.
- [ ] `useAgenda(selectedDate)` → range `localDayBoundsUtc(selectedDate).startUtc` … `localDayBoundsUtc(addDays(selectedDate, 7)).startUtc`, dikelompokkan per `toLocalDate(start)`. Mutasi memanggil `invalidate.events()`.
- [ ] `eventBar.ts`: `eventBarKind(source, status): 'local'|'work-confirmed'|'work-tentative'|'personal'|'declined'`. `declined` diprioritaskan untuk semua source, dan `outlook`+`tentative` → `work-tentative`. Ada juga `EVENT_BAR_CLASS: Record<kind, string>` (kelas §3.2).
- [ ] `validation.ts`: `validateEventInput(i): { ok: true } | { ok: false; errors: Partial<Record<keyof LocalEventInput, string>> }`. Aturannya: judul trim 1–300; `endTime > startTime` bila bukan all-day; `meetingUrl` kosong atau diawali `http://`/`https://`.
- [ ] `AgendaList`: header per tanggal `formatLongId` (contoh "Rabu, 9 Desember 2026", tebal untuk hari terpilih). `AgendaItem` = kolom jam `HH:mm` (`tabular-nums`, "Sehari" untuk all-day) + batang vertikal 3px (`eventBarKind`) + judul + baris lokasi/ikon `Video` jika ada URL (klik → `openUrl` dari plugin-opener). Item `source='local'` bisa diklik → `EventDialog` mode edit (ada tombol Hapus). Item sumber lain read-only (cursor default).
- [ ] Empty state: "Tidak ada agenda 7 hari ke depan" + tombol `+ Tambah Event`.
- [ ] `EventDialog`: field Judul*, Tanggal (default `selectedDate`), toggle Sehari penuh, Mulai/Selesai (default jam bulat berikutnya +60m), Lokasi, Link rapat. `Enter` = simpan, `Esc` = tutup, error tampil inline di bawah field. Tombol utama `Simpan Event` (primary sage). Setelah simpan, toast "Event disimpan" dan titik kalender ikut ter-update (`['events']` di-invalidate).
- [ ] Tombol `+ Tambah Event` full-width di dasar kolom kiri (`variant="primary"`, ikon `Plus`).

**Tes:**
- `eventBarKind('local','confirmed') === 'local'`, `('outlook','confirmed') === 'work-confirmed'`, `('outlook','tentative') === 'work-tentative'`, `('google','confirmed') === 'personal'`, `('google','declined') === 'declined'`.
- `validateEventInput({title:'  ', …}).ok === false`; `{startTime:'10:00', endTime:'09:30', isAllDay:false}` → `errors.endTime` ada; `meetingUrl:'teams.microsoft.com/x'` → error; judul `O'Neil "Q4"` → ok.

**DoD:**
- [ ] Klik `+ Tambah Event` → modal krem membulat 14px. Isi "Meeting SCG" 09:30–10:30 "Ruang Rapat A" → muncul di agenda "Rabu, 9 Desember 2026" dengan batang sage lembut, dan titik muncul di kalender.
- [ ] Jam selesai < mulai → pesan error inline dan tidak tersimpan. Judul berisi apostrof/kutip tersimpan utuh.
- [ ] Event besok tampil di grup "Kamis, 10 Desember 2026". Pilih tanggal lain di kalender → agenda mulai dari tanggal itu.
- [ ] Klik event → edit judul → tersimpan. Klik Hapus → hilang (baris DB punya `deleted_at`).
- [ ] Event dengan link `https://…` menampilkan ikon video, dan klik membuka browser default.
- [ ] Gate hijau.

**Commit:** `feat(calendar): add vertical agenda with status bars and local event create/edit/delete dialog`

---

### Step 1.2a — Quick Capture Bar + `Ctrl+K` (in-app) & `Ctrl+Alt+K` (global)

**Tujuan tunggal:** Bar tangkap cepat yang menyimpan ke Inbox/Hari Ini, plus kedua shortcut dengan perilaku Esc-hide yang aman.
- **In-scope:** `tasksRepo.createTask`, `QuickCaptureBar`, `useCaptureShortcuts`, Rust `shortcut.rs` / `window.rs::show_main` / `runtime.rs`, izin window, status shortcut di Diagnostik.
- **Out-of-scope:** daftar tugas (1.2b), tray (1.3b). Sebelum tray ada, jendela yang di-hide dipulihkan dengan `Ctrl+Alt+K`.

**File:**
- `[NEW]` `src-tauri/src/shortcut.rs` · `src-tauri/src/window.rs` · `src-tauri/src/runtime.rs` · `src/db/repos/tasksRepo.ts` · `src/features/tasks/QuickCaptureBar.tsx` · `src/features/tasks/useCaptureShortcuts.ts` · `src/features/tasks/useTasks.ts` · `src/hooks/useTauriEvent.ts`
- `[MODIFY]` `src-tauri/Cargo.toml` (+`tauri-plugin-global-shortcut`) · `src-tauri/src/lib.rs` · `capabilities/default.json` (+4 izin window) · `src/stores/uiStore.ts` (+`captureFocusNonce`, `summonedByHotkey`, `requestCaptureFocus`, `clearSummon`) · `src/features/settings/DiagnosticsSection.tsx` (+status shortcut) · `HomePage.tsx`

**Teknis (Rust):**
- [ ] `window.rs`: `pub fn show_main(app: &AppHandle, summon_capture: bool)` → `get_webview_window("main")` → `unminimize()`, `show()`, `set_focus()`. Jika `summon_capture`, panggil `emit_to("main", "quick-capture://summon", ())`. Error di-log dengan `eprintln!` dan tidak pernah panic.
- [ ] `shortcut.rs`:
  ```rust
  pub fn summon_shortcut() -> Shortcut { Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyK) }
  pub fn plugin() -> TauriPlugin<Wry>          // Builder::new().with_handler(|app, sc, ev| if sc == &summon_shortcut() && ev.state() == ShortcutState::Pressed { window::show_main(app, true) })
  pub fn register(app: &AppHandle)             // app.global_shortcut().register(summon_shortcut()); simpan hasil ke RuntimeStatus (Ok/Err(msg)) — TIDAK menggagalkan setup
  ```
- [ ] `runtime.rs`: `#[derive(Default)] pub struct RuntimeStatus(Mutex<RuntimeInner>)`, `#[tauri::command] get_runtime_status(state) -> RuntimeStatusDto`.
- [ ] `lib.rs`: `.plugin(shortcut::plugin())`, `.manage(runtime::RuntimeStatus::default())`, `setup` → `shortcut::register(app.handle())`, handler + `runtime::get_runtime_status`.

**Teknis (TS):**
- [ ] `tasksRepo.createTask(i: NewTaskInput): Promise<Task>`. `NewTaskInput = { title: string; priority?: TaskPriority; dueDate?: LocalDate|null; projectId?: ID|null; importance?: Importance; estMinutes?: number }`. Default `priority='Inbox'`, `dueDate=null`. Judul di-`trim()`, dan judul kosong → `throw new ValidationError('title')` sebelum menyentuh SQL. `sort_order = (SELECT COALESCE(MAX(sort_order),0)+1 FROM tasks)`.
- [ ] `QuickCaptureBar`: `input` placeholder `Tangkap ide / tugas cepat… (Ctrl+K)` + tombol `+ Tugas`.
  - `Enter` → Inbox; toast "Masuk Inbox".
  - Tombol `+ Tugas` atau `Shift+Enter` → `{ priority:'Reguler', dueDate: today }`; toast "Ditambahkan ke hari ini".
  - Input dikosongkan dan fokus dipertahankan. Batas 500 karakter (`maxLength`). Setelah submit, panggil `invalidate.tasks()`.
- [ ] `useCaptureShortcuts()` (dipasang sekali di `AppShell`):
  - `keydown` window: `(e.ctrlKey && !e.altKey && !e.shiftKey && e.key.toLowerCase()==='k')` → `preventDefault()`. Diabaikan bila ada `[role="dialog"]` terbuka. Jika tidak, `requestCaptureFocus('ctrl-k')`.
  - `useTauriEvent('quick-capture://summon', () => requestCaptureFocus('hotkey'))`.
- [ ] `QuickCaptureBar` meng-*observe* `captureFocusNonce` → `inputRef.current.focus(); select()`. `onKeyDown Escape`: jika `summonedByHotkey`, panggil `getCurrentWindow().hide()` lalu `clearSummon()`. Jika tidak, `blur()`. `onBlur` → `clearSummon()` (agar Esc di sesi normal tidak pernah menyembunyikan jendela).

**DoD:**
- [ ] Bar tampil ramping di puncak kolom tengah dengan placeholder yang memuat `(Ctrl+K)`.
- [ ] Ketik "Cek invoice" + `Enter` → toast "Masuk Inbox". Baris DB `priority='Inbox'`, `due_date NULL`.
- [ ] Klik di mana saja lalu tekan `Ctrl+K` → kursor langsung di bar. `Ctrl+K` di aplikasi lain (Outlook/VS Code) **tidak** memunculkan Haven.
- [ ] Minimize Haven, buka Notepad, tekan `Ctrl+Alt+K` → jendela muncul di depan dengan kursor di bar. Ketik + `Enter` → tersimpan. Tekan `Esc` → jendela tersembunyi (hilang dari taskbar). Tekan `Ctrl+Alt+K` lagi → kembali.
- [ ] Buka app normal (tanpa hotkey), fokus bar, tekan `Esc` → hanya blur, jendela **tidak** tersembunyi.
- [ ] Spasi saja + `Enter` → tidak tersimpan (tanpa error merah). Diagnostik → "Shortcut global: Terdaftar".
- [ ] Gate hijau.

**Commit:** `feat(capture): add inline quick capture with in-app Ctrl+K and global Ctrl+Alt+K summon/Esc-hide`

---

### Step 1.2b — Panel Tengah Atas: Top 3 MITs, Tugas Pendukung (Overdue) & Inbox

**Tujuan tunggal:** Zona eksekusi harian: maksimal 3 MIT, daftar pendukung collapsible dengan deteksi Overdue, dan seksi Inbox untuk triage.
- **In-scope:** `taskBuckets`, query hari ini, mutasi tugas (centang, promosi/demosi MIT, pindah ke hari ini, hapus, edit), `TodayTasksPanel`/`MitList`/`SupportingTasks`/`InboxTasks`/`TaskRow`/`TaskDialog`, `RoundCheckbox`, `Badge`, `Collapsible`.
- **Out-of-scope:** tombol `▶` aktif (1.3a — dirender `disabled` dengan tooltip "Timer di Step 1.3"), field proyek di dialog (1.4), drag-and-drop urutan.

**File:**
- `[NEW]` `src/lib/taskBuckets.ts` (+test) · `src/features/tasks/TodayTasksPanel.tsx` · `MitList.tsx` · `SupportingTasks.tsx` · `InboxTasks.tsx` · `TaskRow.tsx` · `TaskDialog.tsx` · `src/components/ui/RoundCheckbox.tsx` · `Badge.tsx` · `Collapsible.tsx` · `SectionHeader.tsx`
- `[MODIFY]` `src/db/repos/tasksRepo.ts` · `src/features/tasks/useTasks.ts` · `HomePage.tsx`

**Teknis:**
- [ ] `tasksRepo`:
  - `listTodayRows(today): Promise<TaskWithProject[]>`:
    ```sql
    SELECT t.*, p.name AS project_name, p.category AS project_category
    FROM tasks t LEFT JOIN projects p ON p.id = t.project_id AND p.deleted_at IS NULL
    WHERE t.deleted_at IS NULL AND (
      (t.priority = 'Inbox' AND t.due_date IS NULL AND t.is_done = 0)
      OR (t.due_date IS NOT NULL AND t.due_date <= $1 AND t.is_done = 0)
      OR (t.is_done = 1 AND t.due_date <= $1 AND t.completed_at >= $2 AND t.completed_at < $3))
    ORDER BY t.sort_order, t.created_at
    ```
    (`$2`/`$3` = `localDayBoundsUtc(today)`)
  - `setTaskDone(id, done)` → `is_done`, `completed_at = done ? nowIso() : NULL`
  - `promoteToMit(id, today)`: `SELECT COUNT(*) … WHERE priority='MIT' AND due_date=$1 AND deleted_at IS NULL AND id<>$2`. Jika ≥ 3 → `throw new MitSlotsFullError()`. Jika tidak → `priority='MIT', due_date=today`.
  - `demoteToSupporting(id)` → `priority='Reguler'`
  - `moveToToday(id, today)` → `priority = CASE WHEN priority='Inbox' THEN 'Reguler' ELSE priority END, due_date=today`
  - `updateTask(id, patch: TaskPatch)` dengan whitelist kolom `title|priority|importance|due_date|est_minutes|project_id`
  - `softDeleteTask(id)`
- [ ] `taskBuckets.ts` (murni): `bucketTodayTasks(rows: TaskWithProject[], today: LocalDate): TodayBuckets`
  - `mits` = `priority==='MIT' && dueDate===today`, maksimal 3 pertama; kelebihannya masuk `supporting`.
  - `inbox` = `priority==='Inbox' && dueDate===null && !isDone`.
  - `supporting` = sisanya, dengan `isOverdue = !isDone && dueDate! < today`. Urutan: overdue → belum selesai → selesai.
- [ ] `useTodayTasks(today)` → `useQuery(qk.tasksToday(today), () => listTodayRows(today).then(r => bucketTodayTasks(r, today)))`. Semua mutasi memakai `onSuccess: invalidate.tasks`. `MitSlotsFullError` → toast "Slot MIT penuh (maks 3). Turunkan salah satu dulu."
- [ ] `TaskRow` (prop `variant: 'mit'|'supporting'|'inbox'`):
  - `RoundCheckbox` (22px; label aria "Tandai selesai: {judul}") · judul (truncate, `title` attr berisi teks penuh, `line-through text-forest-muted` jika selesai) · `Badge` kategori proyek (jika ada) · `Badge` importance · `{est}m` · `Badge` "Overdue" (danger) · tombol `▶` (disabled di step ini) · menu aksi `MoreHorizontal` (Radix Dialog sederhana atau `details`): Edit, ↑ MIT / ↓ Pendukung, Hapus.
  - Varian `inbox` mengganti checkbox dan `▶` dengan tombol `→ Hari Ini` dan `→ MIT`.
- [ ] `MitList`: `SectionHeader` "ZONA EKSEKUSI HARIAN — Top 3 MITs" + `n/3`. Selalu 3 slot; slot kosong = baris garis putus-putus sand dengan teks "Slot MIT kosong — angkat dari Pendukung/Inbox". Baris MIT lebih tinggi (h-12, judul `text-md`).
- [ ] `SupportingTasks`: `Collapsible` "Tugas Pendukung Hari Ini ({n belum selesai})" (default terbuka; status buka/tutup disimpan di `uiStore` in-memory). Ada tombol kecil `+` untuk tambah langsung (fokus ke Quick Capture).
- [ ] `InboxTasks`: `Collapsible` "Inbox ({n})", default tertutup. Tidak dirender bila n=0.
- [ ] `TaskDialog` (Edit): Judul*, Prioritas (segmented MIT/Reguler/Inbox), Importance (High/Med/Low), Estimasi (menit, 5–480, step 5), Tanggal (date input; kosong = tanpa tanggal). Validasi judul sama dengan repo. Memilih MIT saat slot penuh → error inline.

**Tes (`taskBuckets.test.ts`, today='2026-12-09'):**
- 4 tugas MIT due today → `mits.length === 3`, yang ke-4 ada di `supporting`.
- Reguler due `2026-12-08` belum selesai → di `supporting` dengan `isOverdue === true`, urutan pertama.
- MIT due `2026-12-08` belum selesai → **bukan** di `mits`, tetapi di `supporting` dengan `isOverdue`.
- Inbox tanpa tanggal → `inbox`. Reguler due today yang selesai → di `supporting` urutan terakhir dengan `isOverdue === false`.

**DoD:**
- [ ] Di bawah Quick Capture tampil "Top 3 MITs" dengan 3 slot kosong putus-putus, lalu "Tugas Pendukung Hari Ini (n)", lalu "Inbox (n)" berisi hasil capture 1.2a.
- [ ] Inbox → `→ MIT` → pindah ke slot MIT (lencana Med, `30m`). Ulangi sampai 3. Yang ke-4 → toast "Slot MIT penuh".
- [ ] Centang MIT → coret dan pudar, tetap di slot (counter tetap `3/3`). Uncentang → kembali normal.
- [ ] Ubah `due_date` satu tugas Reguler ke kemarin via Edit → muncul paling atas di Pendukung dengan lencana "Overdue" terakota.
- [ ] Collapse/expand Pendukung berjalan halus. Edit judul via dialog → tersimpan. Hapus → hilang.
- [ ] Restart app → semua state tetap (persisten SQLite).
- [ ] Gate hijau.

**Commit:** `feat(tasks): add top-3 MIT slots, collapsible supporting list with overdue detection and inbox triage`

---

### Step 1.3a — Engine Focus Timer (timestamp + Rust coordinator + Toast + suara)

**Tujuan tunggal:** Timer 25/50 menit dari tombol `▶` atau pill, akurat berbasis timestamp, dengan Rust sebagai otoritas penyelesaian (Toast), serta log ke `focus_sessions` dan `tasks.actual_minutes`.
- **In-scope:** `timerMath`, `timerStore`, `focusRepo`, `timer.rs` (state + ticker + notifikasi), `TimerPill` hidup, `StartTimerPopover`, `chime.ts`, `useTimerBridge`, hidrasi saat restart, `TimerSection` di Settings, aktivasi `▶` di `TaskRow`.
- **Out-of-scope:** tray, tooltip, close-to-tray, menu pause tray (1.3b).

**File:**
- `[NEW]` `src/lib/timerMath.ts` (+test) · `src/stores/timerStore.ts` · `src/db/repos/focusRepo.ts` · `src/features/timer/StartTimerPopover.tsx` · `useTimerBridge.ts` · `chime.ts` · `src/features/settings/TimerSection.tsx` · `src/components/ui/Popover.tsx` · `src-tauri/src/timer.rs`
- `[MODIFY]` `src/features/timer/TimerPill.tsx` · `src/features/tasks/TaskRow.tsx` (`▶` aktif) · `src/db/repos/tasksRepo.ts` (+`addActualMinutes`) · `src/features/settings/sections.ts` · `src/app/AppShell.tsx` (pasang `useTimerBridge`) · `src-tauri/Cargo.toml` (+`tauri-plugin-notification`) · `src-tauri/src/lib.rs`
- `npm install @radix-ui/react-popover` · `cargo add tauri-plugin-notification --manifest-path src-tauri/Cargo.toml`

**Kontrak TS:**
```ts
// stores/timerStore.ts
export type TimerStatus = 'idle' | 'running' | 'paused';
export interface TimerSnapshot { status: TimerStatus; sessionId: string|null; taskId: ID|null; label: string;
  plannedMinutes: number; startedAt: IsoDateTime|null; endMs: number|null; remainingMs: number|null }
export interface TimerActions {
  start(o: { taskId: ID|null; label: string; minutes: 25|50 }): Promise<void>;
  pause(): Promise<void>; resume(): Promise<void>; stop(): Promise<void>;
  togglePause(): Promise<void>;                     // dipakai tray (1.3b)
  onFinished(sessionId: string): Promise<void>;     // dari event Rust, idempoten
  hydrate(): Promise<void>;                         // dipanggil sekali setelah DbGate sukses
}
// lib/timerMath.ts
export function remainingMs(s: TimerSnapshot, nowMs: number): number;   // running: max(0,end-now); paused: remainingMs; idle: planned*60000
export function formatMMSS(ms: number): string;                         // ceil detik → "MM:SS"
export function elapsedMinutes(s: TimerSnapshot, nowMs: number): number;// round((planned*60000 - remaining)/60000)
export type HydrateDecision = 'idle' | 'resume' | 'keep-paused' | 'finalize-completed';
export function hydrateDecision(s: TimerSnapshot|null, nowMs: number): HydrateDecision;
```
**Kontrak Rust (`timer.rs`):**
```rust
#[derive(Deserialize, Clone)] #[serde(rename_all="camelCase")]
pub struct TimerSyncPayload { status: String, session_id: Option<String>, end_ms: Option<i64>, remaining_ms: Option<i64>, label: String }
#[derive(Default)] pub struct TimerState(pub Mutex<TimerInner>);   // TimerInner { payload: Option<TimerSyncPayload>, fired_for: Option<String> }
#[tauri::command] pub fn timer_sync(state: State<TimerState>, payload: TimerSyncPayload) -> Result<(), String>
pub fn spawn_ticker(app: AppHandle)          // std::thread, loop sleep 500ms
pub fn tooltip_text(p: Option<&TimerSyncPayload>, now_ms: i64) -> String   // dipakai 1.3b, diuji sekarang
```

**Alur data:**
```mermaid
sequenceDiagram
  participant U as User
  participant S as timerStore (JS)
  participant DB as SQLite
  participant R as timer.rs ticker
  U->>S: klik ▶ (25m) — primeAudio()
  S->>DB: setJson('timer.state', snapshot{running,endMs})
  S->>R: invoke timer_sync(running, endMs, sessionId)
  loop tiap 500ms (tetap jalan saat WebView ter-throttle)
    R->>R: now >= endMs && fired_for != sessionId ?
  end
  R->>R: fired_for = sessionId; Toast "Sesi fokus selesai"
  R-->>S: emit timer://finished {sessionId}
  S->>DB: INSERT OR IGNORE focus_sessions(id=sessionId,...)
  S->>DB: jika inserted: UPDATE tasks SET actual_minutes += planned
  S->>S: playChime() (jika tidak mute), status idle, timer_sync(idle)
```

**Teknis:**
- [ ] Setiap aksi store: `set(state)` → `setJson('timer.state', snapshot)` → `invoke('timer_sync', { payload })`.
  - `start` membuat `sessionId = newId()`, `startedAt = nowIso()`, `endMs = Date.now() + minutes*60000`.
  - `pause` menyimpan `remainingMs`, lalu `endMs = null`.
  - `resume` menghitung `endMs = now + remainingMs`.
- [ ] `stop()`: jika `elapsedMinutes ≥ 1` → `logSession({ completed:false, actualMinutes: elapsed })`. Jika tidak, buang. Setelah itu reset ke idle.
- [ ] `onFinished(id)`: abaikan jika `id !== sessionId` atau `status === 'idle'`. Jika tidak → `logSession({ completed:true, actualMinutes: plannedMinutes, endedAt: new Date(endMs).toISOString() })` → chime → toast in-app "Sesi fokus selesai — {label}" → idle.
  **JS tidak pernah memanggil `onFinished` dari tick-nya sendiri.** Saat tersisa 0, pill hanya menampilkan `00:00` dan menunggu event dari Rust.
- [ ] `focusRepo.logSession(s): Promise<boolean>`: `INSERT OR IGNORE INTO focus_sessions …`. Jika `rowsAffected === 1 && taskId`, panggil `tasksRepo.addActualMinutes(taskId, actualMinutes)`. Kembalikan `inserted`. Setelahnya `invalidate.tasks()`.
- [ ] `hydrate()` berdasarkan `hydrateDecision`:
  - `finalize-completed` (running & `endMs ≤ now`) → log sesi selesai tanpa chime + toast "Sesi fokus selesai saat aplikasi tertutup".
  - `resume` → `timer_sync(running)`.
  - `keep-paused` → `timer_sync(paused)`.
- [ ] Rust ticker: lock → jika `status=="running" && now_ms >= end_ms && fired_for != session_id` → set `fired_for`, unlock → `app.notification().builder().title("Sesi fokus selesai").body(format!("{label} — waktunya istirahat sejenak")).show()` → `app.emit("timer://finished", json!({"sessionId": id}))`. `now_ms` dari `SystemTime::now().duration_since(UNIX_EPOCH)`.
- [ ] `lib.rs`: `.plugin(tauri_plugin_notification::init())`, `.manage(timer::TimerState::default())`, `setup` → `timer::spawn_ticker(app.handle().clone())`, handler + `timer::timer_sync`.
- [ ] `TimerPill`:
  - *idle:* `Timer` + `MM:SS` sesuai default; klik → popover `[Mulai 25m] [Mulai 50m]` (label "Sesi fokus").
  - *running:* `bg-sage`, waktu + label terpotong 18 karakter; klik → popover berisi judul tugas, `Jeda`, `Hentikan`.
  - *paused:* `bg-sand` + ikon `Pause`; menu `Lanjutkan`/`Hentikan`.
  - Tick tampilan: `requestAnimationFrame`/`setInterval(250)` **hanya untuk render**, aktif saat `running && document.visibilityState==='visible'`. Nilainya selalu `remainingMs(snapshot, Date.now())`.
  - `aria-live="off"`. Label aksesibel: "Timer fokus, sisa 18 menit 42 detik".
- [ ] `TaskRow ▶`: idle → `StartTimerPopover` (25/50, default disorot) → `start({ taskId, label: title, minutes })`. Tugas yang sedang aktif menampilkan ikon `Timer` berdenyut halus (dimatikan oleh `prefers-reduced-motion`). Tugas lain menampilkan `▶` disabled dengan tooltip "Timer sedang berjalan".
- [ ] `chime.ts`: `primeAudio()` (buat/resume `AudioContext` saat gesture klik) · `playChime()` (2 nada sinus 880→660 Hz, gain 0.15, decay eksponensial 1,2 s; tanpa file audio).
- [ ] `TimerSection`: Durasi default (25/50), toggle "Bisukan suara lonceng", tombol "Uji suara".

**Tes (`timerMath.test.ts`):**
- `formatMMSS(25*60000) === '25:00'`, `formatMMSS(1) === '00:01'`, `formatMMSS(0) === '00:00'`
- running `endMs = now + 90_500` → `remainingMs` = 90 500. paused `remainingMs: 30_000` → 30 000 (tidak bergantung `now`).
- `elapsedMinutes` planned 25, sisa 10 menit → 15.
- `hydrateDecision`: running & `endMs < now` → `'finalize-completed'`; running & `endMs > now` → `'resume'`; paused → `'keep-paused'`; `null` → `'idle'`.

**Tes Rust (`timer.rs` `#[cfg(test)]`):** `tooltip_text(None, 0) == "Haven — Siap"`; running sisa 1 122 000 ms label "Finalisasi data" → `"Haven — Fokus: 18:42 (Finalisasi data)"`; label 100 karakter dipotong ke 60 + `…`.

**DoD:**
- [ ] `▶` pada MIT → pilih 25m → pill berubah sage `24:59…` berisi judul tugas.
- [ ] Ubah default ke 1 menit **hanya untuk uji** (sementara via DB: `UPDATE app_settings SET value='1' WHERE key='timer.default_minutes'`; opsi 1m tidak dimunculkan di UI) → minimize jendela → saat `00:00`, **Windows Toast** muncul dan lonceng halus terdengar. (Di mode dev, nama pengirim toast bisa tampil sebagai "Windows PowerShell"; nama app yang benar baru muncul setelah installer M3.)
- [ ] DB: `focus_sessions` bertambah 1 baris `completed=1`, dan `tasks.actual_minutes` tugas tersebut bertambah sesuai durasi.
- [ ] Jeda di 20:00, tunggu 1 menit, lanjutkan → tetap 20:00 lalu turun. Hentikan setelah ≥ 1 menit → baris `completed=0`.
- [ ] Mulai timer → tutup paksa app dari Task Manager → buka lagi sebelum habis → timer melanjutkan dengan sisa yang benar. Ulangi, tetapi buka setelah habis → toast in-app "selesai saat aplikasi tertutup" dan sesi tercatat **satu kali**.
- [ ] Mute di Settings → sesi berikutnya tanpa suara, Toast tetap muncul.
- [ ] Gate hijau (termasuk `cargo test`).

**Commit:** `feat(timer): add timestamp-based focus timer with Rust finish coordinator, native toast, chime and session logging`

---

### Step 1.3b — Windows System Tray, Close-to-Tray & Single Instance

**Tujuan tunggal:** App hidup di tray: `X` menyembunyikan jendela, klik kiri toggle, menu kanan `Open Dashboard` / `Pause·Resume Timer` / `Quit`, dan tooltip status timer live.
- **In-scope:** `tray.rs`, `window.rs::on_window_event`, fitur `tray-icon`, `tauri-plugin-single-instance`, tooltip & label menu dinamis dari ticker, event `tray://toggle-timer`.
- **Out-of-scope:** autostart Windows (opsional M3), ikon tray kustom Tunas (M3, sementara memakai ikon default app).

**File:**
- `[NEW]` `src-tauri/src/tray.rs`
- `[MODIFY]` `src-tauri/Cargo.toml` (`tauri` features `["tray-icon"]`, +`tauri-plugin-single-instance`) · `src-tauri/src/lib.rs` · `src-tauri/src/window.rs` · `src-tauri/src/timer.rs` (ticker memanggil `tray::update`) · `src/features/timer/useTimerBridge.ts` (listen `tray://toggle-timer` → `togglePause()`)

**Teknis:**
- [ ] `tray.rs`:
  ```rust
  pub const TRAY_ID: &str = "main";
  pub struct TrayHandles { pub toggle: MenuItem<Wry> }               // .manage() agar bisa diubah teks/enabled
  pub fn build(app: &AppHandle) -> tauri::Result<()>                 // menu: open | toggle_timer (disabled awal) | separator | quit
  pub fn update(app: &AppHandle, tooltip: &str, status: &str)        // set_tooltip; toggle text "Pause Timer"/"Resume Timer", enabled = status != "idle"
  ```
  - `TrayIconBuilder::with_id(TRAY_ID).icon(app.default_window_icon().unwrap().clone()).tooltip("Haven — Siap").menu(&menu).show_menu_on_left_click(false)`
  - `on_menu_event`: `open` → `window::show_main(app,false)` · `toggle_timer` → `app.emit("tray://toggle-timer", ())` · `quit` → `app.exit(0)`
  - `on_tray_icon_event`: `Click { button: Left, button_state: Up }` → jika jendela `is_visible()` → `hide()`, jika tidak → `show_main(app,false)`
- [ ] `window.rs`: `pub fn on_window_event(w: &Window, e: &WindowEvent)`. Pada `CloseRequested { api, .. }` untuk label `main`: `api.prevent_close(); w.hide()`. Pada hide **pertama** per proses (`static HINT_SHOWN: AtomicBool`), tampilkan notifikasi "Haven tetap berjalan di tray" dengan body "Klik kanan ikon tray → Quit untuk keluar penuh."
- [ ] `timer.rs` ticker: hitung `tooltip_text` setiap tick. Panggil `tray::update` **hanya jika** teks/status berubah dari tick sebelumnya (cache `last_tooltip`).
- [ ] `lib.rs`: `tauri_plugin_single_instance::init(|app, _argv, _cwd| window::show_main(app, false))` **sebagai plugin pertama**; `setup` → `tray::build(app.handle())?`; `.on_window_event(window::on_window_event)`.
- [ ] Sinkronkan ke `capabilities` jika diperlukan: tidak ada perubahan, karena semuanya di sisi Rust.

**DoD:**
- [ ] Ikon Haven muncul di tray Windows (cek juga panel overflow `^`). Hover → "Haven — Siap".
- [ ] Klik `X` → jendela hilang, app tetap hidup di tray, notifikasi petunjuk muncul sekali.
- [ ] Klik kiri ikon → jendela muncul. Klik kiri lagi → tersembunyi.
- [ ] Mulai timer, tutup ke tray → hover menampilkan `Haven — Fokus: MM:SS (judul)` yang berkurang. Klik kanan → `Pause Timer` → tooltip `Jeda: …`, dan label menu berubah `Resume Timer`. Resume → lanjut.
- [ ] Timer habis saat tersembunyi → Toast + sesi tercatat (sama seperti 1.3a).
- [ ] Jalankan `.exe` dev kedua kali (atau `npm run tauri dev` kedua) → tidak ada instance kedua, jendela pertama muncul ke depan.
- [ ] Klik kanan → `Quit` → proses benar-benar berakhir (cek Task Manager).
- [ ] `Ctrl+Alt+K` + `Esc` dari 1.2a tetap berfungsi.
- [ ] Gate hijau.

**Commit:** `feat(tray): add system tray with close-to-tray, live timer tooltip, pause/resume menu and single-instance guard`

---

### Step 1.4 — Panel Tengah Bawah: Kartu Proyek Aktif

**Tujuan tunggal:** Grid 2 kartu proyek `Aktif` dengan filter `Kerja | Pribadi | Semua`, kesehatan, progres otomatis, deadline, dan Next Action 1-klik ke hari ini.
- **In-scope:** `projectMath`, `projectsRepo`, `ProjectsPanel`, `ProjectCard`, `ProjectDialog` (CRUD + daftar/tambah tugas proyek), `ProgressDots`, field Proyek di `TaskDialog`.
- **Out-of-scope:** tampilan siklus hidup lengkap/kanban (M3 Tab Projects), urutan drag.

**File:**
- `[NEW]` `src/lib/projectMath.ts` (+test) · `src/db/repos/projectsRepo.ts` · `src/features/projects/ProjectsPanel.tsx` · `ProjectCard.tsx` · `ProjectDialog.tsx` · `useProjects.ts` · `src/components/ui/ProgressDots.tsx`
- `[MODIFY]` `src/features/tasks/TaskDialog.tsx` (+select Proyek) · `src/db/repos/tasksRepo.ts` (+`listProjectTasks`) · `src/features/home/HomePage.tsx` (pasang panel + komentar slot `EmailDigestPanel` M2 di atasnya)

**Teknis:**
- [ ] `projectMath.ts`: `progressPct(done, total): number` (`total === 0 ? 0 : Math.round(done/total*100)`) · `deadlineLabel(deadline: LocalDate|null, today): { text: string; tone: 'muted'|'warn'|'danger' } | null` (`D-{n}` muted bila n > 7 dan warn bila ≤ 7; `Hari ini` warn; `Lewat {n} hari` danger).
- [ ] `projectsRepo`:
  - `listActiveProjectCards(filter): Promise<ProjectCardData[]>`, terdiri dari 2 query:
    ```sql
    -- (1) agregat
    SELECT p.*, COUNT(t.id) AS total_tasks, COALESCE(SUM(t.is_done),0) AS done_tasks
    FROM projects p LEFT JOIN tasks t ON t.project_id = p.id AND t.deleted_at IS NULL
    WHERE p.deleted_at IS NULL AND p.lifecycle_status = 'Aktif' AND ($1 = 'Semua' OR p.category = $1)
    GROUP BY p.id ORDER BY (p.deadline IS NULL), p.deadline, p.sort_order, p.name;
    -- (2) next action per proyek
    SELECT * FROM (
      SELECT t.id, t.title, t.due_date, t.priority, t.project_id,
             ROW_NUMBER() OVER (PARTITION BY t.project_id ORDER BY (t.due_date IS NULL), t.due_date, t.sort_order, t.created_at) AS rn
      FROM tasks t WHERE t.deleted_at IS NULL AND t.is_done = 0
        AND t.project_id IN (SELECT value FROM json_each($1))) WHERE rn = 1;
    ```
    (`$1` pada query 2 = `JSON.stringify(ids)`)
  - `createProject(i: ProjectInput)`
  - `updateProject(id, patch)` (whitelist `name|category|lifecycle_status|health_status|blocker_note|deadline`)
  - `softDeleteProject(id)`
  - `listProjectsForSelect(): Promise<Pick<Project,'id'|'name'|'category'>[]>` (lifecycle ≠ `Selesai`)
- [ ] `tasksRepo.listProjectTasks(projectId)`: belum selesai dulu, lalu `due_date` dengan NULL di akhir, lalu `sort_order`.
- [ ] `ProjectsPanel`:
  - Header "PROYEK AKTIF" + segmented `Kerja | Pribadi | Semua` (default Semua, `role="radiogroup"`) + tombol `+ Proyek` (primary kecil).
  - Grid `grid-cols-2 gap-3`.
  - Empty state: "Belum ada proyek aktif" + `+ Proyek`.
- [ ] `ProjectCard` (Card, klik area judul → `ProjectDialog` edit):
  - Baris 1: nama (`font-display font-semibold`, truncate) + `Badge` kategori.
  - Baris 2: `ProgressDots value={pct}` (10 titik) + `{pct}%` + `Badge` health + `deadlineLabel`.
  - Baris 3 (opsional): `blocker_note` 1 baris italic muted, hanya bila health ≠ Aman.
  - Divider sand, lalu baris Next: `Next: {title}` + `IconButton ArrowUpToLine` (aria "Angkat ke tugas hari ini") → `tasksRepo.moveToToday(id, today)`. Jika `dueDate === today`, tampilkan `Check` "Hari ini" (disabled). Jika tidak ada next action: "Belum ada langkah berikutnya" + link `+ Tambah langkah` (membuka dialog di seksi tugas).
- [ ] `ProjectDialog`:
  - Nama*, Kategori, Siklus (Ide/Aktif/Ditunda/Selesai), Kesehatan, Catatan kendala (1 baris, maks 140), Deadline.
  - Seksi "Tugas Proyek": daftar ringkas (checkbox selesai + judul) + input inline "Tambah tugas proyek…" → `createTask({ title, projectId, priority:'Reguler', dueDate:null })`.
  - Hapus proyek: konfirmasi dua klik ("Hapus" → "Yakin? Klik lagi") → `softDeleteProject`. Tugas tetap ada tetapi tanpa proyek (join memfilter `p.deleted_at`).
- [ ] `TaskDialog`: tambah select Proyek (`listProjectsForSelect`, opsi "— Tanpa proyek —").

**Tes (`projectMath.test.ts`, today '2026-12-09'):** `progressPct(7,10) === 70`; `progressPct(0,0) === 0`; `progressPct(1,3) === 33`; `deadlineLabel('2026-12-21', today)` → `{ text:'D-12', tone:'muted' }`; `('2026-12-12')` → `D-3` warn; `('2026-12-09')` → `Hari ini`; `('2026-12-06')` → `{ text:'Lewat 3 hari', tone:'danger' }`; `(null)` → `null`.

**DoD:**
- [ ] `+ Proyek` → buat "Proyek Kerja A" (Kerja, deadline +12 hari) dan "Proyek Pribadi B" (Pribadi, Berisiko, catatan kendala) → tampil 2 kartu menyamping.
- [ ] Filter `Kerja` → hanya A. `Pribadi` → hanya B. `Semua` → keduanya.
- [ ] Di dialog A, tambah 10 tugas lalu centang 7 → kartu menampilkan 7 titik sage + `70%` dan lencana `Aman`. Lencana B berwarna amber `Berisiko` dengan catatan kendalanya.
- [ ] "Next: …" menampilkan tugas terdekat. Klik panah angkat → tugas muncul di Tugas Pendukung Hari Ini, dan tombol berubah "Hari ini".
- [ ] Ubah siklus A ke `Ditunda` → kartu hilang dari Home.
- [ ] Edit tugas di MIT → pilih proyek A → lencana `Kerja` muncul di baris MIT.
- [ ] Gate hijau.

**Commit:** `feat(projects): add active project cards with category filter, health badge, auto progress and next-action lift`

---

### Step 1.5 — Panel Kanan + Data Safety (dipecah 5 sub-step)

#### Step 1.5a — Kartu *Catatan Hari Ini*

**Tujuan tunggal:** Kartu sand di puncak kolom kanan yang otomatis menampilkan `adjustment_note` dari review terakhir sebelum hari ini.
- **In-scope:** `reviewsRepo.getPreviousReview`, `TodayNoteCard`. **Out-of-scope:** input review (1.5e).

**File:** `[NEW]` `src/db/repos/reviewsRepo.ts` · `src/features/notes/TodayNoteCard.tsx` · `src/features/review/useReview.ts` · `[MODIFY]` `HomePage.tsx`

**Teknis:**
- [ ] `getPreviousReview(today): Promise<DailyReview|null>` → `SELECT * FROM daily_reviews WHERE deleted_at IS NULL AND review_date < $1 AND adjustment_note IS NOT NULL AND trim(adjustment_note) <> '' ORDER BY review_date DESC LIMIT 1`.
- [ ] Kartu `bg-sand`: label "CATATAN HARI INI" (`text-xs tracking-wider`) + kutipan (`text-md`, `font-display`) + sumber: `dari review semalam` jika `reviewDate === addDays(today,-1)`, selain itu `dari review {Jumat, 4 Des}`.
- [ ] Empty state: "Belum ada catatan. Tulis penyesuaian saat Kalibrasi Malam."

**DoD:**
- [ ] Tanpa data → empty state di kartu sand.
- [ ] `INSERT` review tanggal kemarin dengan `adjustment_note='Review data sebelum meeting jam 09:30.'` → setelah reload, kutipan tampil + "dari review semalam". Ubah tanggalnya ke 3 hari lalu → label tanggal berubah.
- [ ] Gate hijau.

**Commit:** `feat(notes): add today-note card pulling latest adjustment note from previous review`

#### Step 1.5b — *Reminder Hub* + badge lonceng

**Tujuan tunggal:** 4 hitungan live (Overdue, Deadline 7 hari, Email Aksi, Proyek Berisiko), dengan badge lonceng di Top Bar yang memakai sumber sama.
- **In-scope:** `remindersRepo`, `ReminderHub`, `NotificationBell` hidup (popover ringkas). **Out-of-scope:** notifikasi OS untuk reminder.

**File:** `[NEW]` `src/db/repos/remindersRepo.ts` · `src/features/reminders/ReminderHub.tsx` · `useReminders.ts` · `[MODIFY]` `src/components/layout/NotificationBell.tsx` · `src/stores/uiStore.ts` (+`supportingOpen`, `setSupportingOpen`) · `src/features/tasks/SupportingTasks.tsx` (pakai state store + `id="supporting-tasks"`) · `HomePage.tsx`

**Teknis:**
- [ ] `getReminderCounts(today): Promise<ReminderCounts>` dalam satu query (`$1`=today, `$2`=`addDays(today,6)`):
  ```sql
  SELECT
   (SELECT COUNT(*) FROM tasks WHERE deleted_at IS NULL AND is_done=0 AND due_date < $1) AS overdue,
   (SELECT COUNT(*) FROM tasks WHERE deleted_at IS NULL AND is_done=0 AND due_date BETWEEN $1 AND $2) AS due_this_week,
   (SELECT COUNT(*) FROM email_digests WHERE deleted_at IS NULL AND category='Action' AND triage_status='pending') AS action_emails,
   (SELECT COUNT(*) FROM projects WHERE deleted_at IS NULL AND lifecycle_status='Aktif' AND health_status IN ('Berisiko','Terhambat')) AS risky_projects
  ```
- [ ] `ReminderHub`: 4 baris (ikon `AlertCircle` / `CalendarClock` / `Mail` / `FolderKanban`). Angka `tabular-nums font-semibold`. Overdue > 0 → teks danger; Proyek Berisiko > 0 → warn. Email: jika 0, tampilkan hint muted "aktif di M2". Klik baris Overdue → `setSupportingOpen(true)` + `document.getElementById('supporting-tasks')?.scrollIntoView({ behavior:'smooth' })`.
- [ ] `NotificationBell`: badge = `overdue + actionEmails` (disembunyikan bila 0, ditulis `9+` bila > 9). Klik → popover dengan 4 baris yang sama. Hitungan selalu sinkron karena `invalidate.tasks/projects` sudah mencakup `['reminders']`.

**DoD:**
- [ ] Kolom kanan menampilkan "REMINDER HUB" dengan 4 baris angka.
- [ ] Buat tugas due kemarin → Overdue = 1 (merah terakota) dan lonceng ber-badge `1` tanpa reload. Centang tugas itu → kembali 0 dan badge hilang.
- [ ] Tugas due +3 hari → "Deadline 7 hari" bertambah. Ubah health proyek ke `Terhambat` → "Proyek Berisiko" bertambah.
- [ ] Klik baris Overdue → daftar Pendukung terbuka dan tergulir ke sana.
- [ ] Gate hijau.

**Commit:** `feat(reminders): add live reminder hub counts and bell badge`

#### Step 1.5c — *Habit Hari Ini* + Skor Konsistensi 30 Hari

**Tujuan tunggal:** Ceklis habit hari ini yang dikelompokkan per waktu rutinitas, dengan metrik kuantitatif, skor konsistensi 30 hari, dan dialog kelola habit.
- **In-scope:** `habitMath`, `habitsRepo`, `HabitTodayCard`, `HabitRow`, `HabitManagerDialog`, `DotRating`/`RoundCheckbox` reuse. **Out-of-scope:** matriks 7 hari, Log Eksplorasi Keterampilan (M3; tabel `skill_logs` sudah ada).

**File:** `[NEW]` `src/lib/habitMath.ts` (+test) · `src/db/repos/habitsRepo.ts` · `src/features/habits/HabitTodayCard.tsx` · `HabitRow.tsx` · `HabitManagerDialog.tsx` · `useHabits.ts` · `[MODIFY]` `HomePage.tsx`

**Teknis:**
- [ ] `habitMath.ts`:
  ```ts
  export function routineBlock(now: Date): RoutineTime;            // jam < 11 → Pagi; < 17 → Siang; else Malam
  export function sortByRoutine<T extends { routineTime: RoutineTime; sortOrder: number }>(items: T[], current: RoutineTime): T[]; // blok aktif dulu, lalu urutan siklik
  export function consistency30(habits: { id: string; targetPerWeek: number; createdAt: IsoDateTime }[],
    logs: { habitId: string; logDate: LocalDate; completed: boolean }[], today: LocalDate): number | null;
  ```
  Rumus `consistency30`: jendela = 30 hari terakhir (termasuk hari ini). Per habit: `days = min(30, selisih hari sejak createdAt lokal + 1)`, `expected = targetPerWeek * days / 7`, `done = jumlah log completed di jendela`, skor = `min(done, expected)`. Hasil = `round(100 * Σskor / Σexpected)`, atau `null` jika `Σexpected = 0`.
- [ ] `habitsRepo`:
  - `listHabitsToday(today)`: `habits` LEFT JOIN `habit_logs` pada `log_date=$1` dan `deleted_at IS NULL`, hanya `is_active=1`.
  - `listLogsInRange(from, to)`
  - `toggleHabit(habitId, date, completed)` dan `setHabitMetric(habitId, date, value: number|null)`. Keduanya upsert `ON CONFLICT(habit_id, log_date) DO UPDATE … deleted_at = NULL`. Metrik > 0 otomatis `completed=1`.
  - `listAllHabits()`, `createHabit(i)`, `updateHabit(id, patch)`, `archiveHabit(id)` (`is_active=0`).
- [ ] `HabitTodayCard`: header "HABIT HARI INI" + `Badge` konsistensi (`86%` atau `—`) dengan tooltip "Konsistensi 30 hari vs target mingguan", ditambah `IconButton Settings2` "Kelola habit". Isi dikelompokkan dengan sub-header `Pagi`/`Siang`/`Malam` (blok aktif paling atas, label "sekarang").
- [ ] `HabitRow`: `RoundCheckbox` (checked = `bg-sage-soft`) + nama + chip metrik: `(5 km)` dari target, atau nilai log jika sudah diisi. Klik chip → input angka inline (`step=0.1`, Enter simpan, Esc batal).
- [ ] `HabitManagerDialog`: daftar habit aktif (edit inline: nama*, target/minggu 1–7, waktu rutinitas, target metrik, satuan) + `+ Tambah habit` + `Arsipkan`. Seksi "Diarsipkan" bisa diaktifkan kembali.
- [ ] Empty state kartu: "Belum ada habit" + tombol "Tambah habit".

**Tes (`habitMath.test.ts`, today '2026-12-09'):**
- 1 habit target 7, dibuat ≥ 30 hari lalu, 30 log completed → `100`.
- target 5, 15 log completed dalam 30 hari → `round(100*15/21.43) = 70`.
- habit dibuat hari ini, target 7, 1 log hari ini → `100`. Tanpa habit → `null`.
- `routineBlock(new Date('2026-12-09T10:59:00+08:00')) === 'Pagi'`, `11:00 → 'Siang'`, `17:00 → 'Malam'`.
- `sortByRoutine([...Pagi, Siang, Malam], 'Malam')` → urutan Malam, Pagi, Siang.

**DoD:**
- [ ] Kelola → tambah "Lari Pagi" (Pagi, 4x/mg, 5 km), "Belajar AI" (Malam, 5x, 30 m), "Hidrasi" (Siang, 7x, 2 L) → tampil dalam grup dengan blok waktu sekarang paling atas.
- [ ] Centang "Lari Pagi" → sel sage lembut. Isi metrik "Hidrasi" = 2 → otomatis tercentang dan chip `(2 L)`.
- [ ] Badge konsistensi berubah dari `—` menjadi persentase setelah ada log. Uncentang → persentase turun.
- [ ] Arsipkan habit → hilang dari kartu, tetapi muncul di seksi Diarsipkan.
- [ ] Gate hijau.

**Commit:** `feat(habits): add today habit checklist with routine grouping, metrics, 30-day consistency and habit manager`

#### Step 1.5d — Data Safety: Backup `VACUUM INTO` (rotasi 7) + Export JSON + Popover `[☁]`

**Tujuan tunggal:** Snapshot DB konsisten ke folder pilihan user (otomatis harian + manual), Export JSON, dan popover Unified Sync & Health Hub dengan indikator warna. Kontrak integrasi M2 dipasang sebagai stub.
- **In-scope:** `backup.rs`, `sqlx`, plugin dialog+fs, `backupService`, `useAutoBackup`, `exportRepo`/`exportJson`, `syncIndicator`, `SyncHubPopover`, `SyncButton` hidup, `BackupSection`, `integrations/*` stub, backup pra-migrasi.
- **Out-of-scope:** restore (M3, Open Question #2), sync `.ics`/email (M2).

**File:**
- `[NEW]` `src-tauri/src/backup.rs` · `src/features/sync/backupService.ts` · `useAutoBackup.ts` · `exportJson.ts` · `SyncHubPopover.tsx` · `src/db/repos/exportRepo.ts` · `src/lib/syncIndicator.ts` (+test) · `src/features/settings/BackupSection.tsx` · `src/integrations/calendar/CalendarProvider.ts` · `src/integrations/email/EmailProvider.ts` · `src/integrations/syncRegistry.ts` · `src/types/integrations.ts`
- `[MODIFY]` `src-tauri/Cargo.toml` (+`tauri-plugin-dialog`, `tauri-plugin-fs`, `sqlx`) · `src-tauri/src/lib.rs` · `capabilities/default.json` (+`dialog:default`, `fs:allow-write-text-file`) · `src/components/layout/SyncButton.tsx` · `src/features/settings/sections.ts` · `src/db/migrate.ts` (backup pra-migrasi) · `src/app/AppShell.tsx` (pasang `useAutoBackup`)
- `npm install @tauri-apps/plugin-dialog @tauri-apps/plugin-fs` · `cargo add tauri-plugin-dialog tauri-plugin-fs --manifest-path src-tauri/Cargo.toml` · `cargo add sqlx@0.8 --no-default-features --features sqlite,runtime-tokio --manifest-path src-tauri/Cargo.toml` → lalu **cek `cargo tree -i libsqlite3-sys`** (satu versi).

**Kontrak Rust (`backup.rs`):**
```rust
pub const BACKUP_PREFIX: &str = "haven_backup_";
pub fn is_valid_date_stamp(s: &str) -> bool;                                   // persis YYYY-MM-DD, digit
pub fn select_files_to_delete(names: &[String], keep: usize) -> Vec<String>;   // hanya nama cocok pola, urut desc, sisakan `keep`
#[derive(Serialize)] #[serde(rename_all="camelCase")] pub struct BackupResult { path: String, size_bytes: u64, removed: Vec<String> }
#[tauri::command] pub async fn backup_database(app: AppHandle, dest_dir: String, date_stamp: String, keep: u32) -> Result<BackupResult, String>
```
Implementasi mengikuti diagram §4.3:
- Koneksi `SqliteConnectOptions::new().filename(db_path).create_if_missing(false)` → `sqlx::query("VACUUM INTO ?1").bind(tmp_str).execute(&mut conn)`.
- Verifikasi: `SELECT * FROM pragma_integrity_check` pada tmp == `"ok"`.
- `std::fs::rename(tmp, final)` (menimpa di Windows).
- Rotasi via `select_files_to_delete` dan `remove_file`. Kegagalan hapus satu file tidak menggagalkan backup.

**Kontrak TS:**
```ts
// features/sync/backupService.ts
export type BackupReason = 'auto' | 'manual' | 'close-day' | 'pre-migration';
export type BackupOutcome = { status: 'ok'; path: string; removed: string[] } | { status: 'not_configured' } | { status: 'error'; code: string; message: string };
export async function runBackup(reason: BackupReason): Promise<BackupOutcome>;  // baca backup.dir/keep → invoke → tulis backup.last_* → invalidate.settings()
export function backupErrorMessage(code: string): string;  // BACKUP_DIR_NOT_FOUND → "Folder backup tidak ditemukan (OneDrive offline/terhapus?)" dst.
// features/sync/useAutoBackup.ts — tunda 10 dtk setelah start, lalu cek tiap 30 menit:
//   backup.dir ada && (last_at kosong || toLocalDate(last_at) !== today) → runBackup('auto'); tanpa toast (hanya status)
// db/repos/exportRepo.ts
export const EXPORT_TABLES = ['projects','tasks','focus_sessions','habits','habit_logs','skill_logs','daily_reviews','email_digests','calendar_events_cache','app_settings'] as const;
export async function dumpAll(): Promise<{ format: 'haven-export'; schemaVersion: number; exportedAt: IsoDateTime; tables: Record<string, unknown[]> }>;
// features/sync/exportJson.ts
export async function exportAllToJson(): Promise<'saved' | 'cancelled'>;  // save() default `haven_export_${today}.json` → writeTextFile
// lib/syncIndicator.ts
export function syncHubIndicator(i: { backupDirSet: boolean; lastBackupStatus: string|null; lastBackupAt: IsoDateTime|null; sources: SyncSourceStatus[] }, today: LocalDate): 'healthy'|'neutral'|'warning';
```
Aturan indikator:
- `warning`: `lastBackupStatus` diawali `error` atau ada sumber `state==='error'`.
- `healthy`: folder diset + status `ok` + backup terakhir ≥ kemarin + tidak ada error. Sumber `not_configured` diabaikan.
- Selain itu `neutral`.

**Teknis UI:**
- [ ] `SyncButton`: ikon `Cloud`. `healthy` → `text-sage`; `neutral` → `text-forest-muted`; `warning` → titik 6px `bg-warn` di pojok kanan atas. Klik → `SyncHubPopover` (lebar 340).
- [ ] `SyncHubPopover`:
  - **External Sync:** daftar dari `listSyncSources()` (M1: "Kalender Outlook (.ics)", "Kalender Google (.ics)", "Email Classic Outlook", masing-masing "Belum dikonfigurasi · Milestone 2") + tombol `Sync Semua Sekarang` disabled.
  - **Data Safety:** path folder (atau "Folder backup belum dipilih" + `Pilih folder`), "Snapshot terakhir: hari ini 07:12 · ok" / pesan error, tombol `Backup Snapshot` (primary) dan `Export JSON` (soft).
- [ ] `BackupSection` (Settings): `Pilih folder…` (`open({ directory: true, title: 'Pilih folder backup (mis. OneDrive/Google Drive lokal)' })`). Tolak jika sama dengan `dataDir` ("Pilih folder di luar folder data aktif"). Tampilkan "Retensi: 7 snapshot harian terakhir", `Backup sekarang`, dan hasil terakhir.
- [ ] `migrate.ts`: sebelum migrasi pending pada DB yang sudah `v ≥ 1` → `invoke('backup_database', { destDir: dataDir + '\\pre-migration', dateStamp: today, keep: 3 })`. Folder dibuat oleh Rust `create_dir_all` **khusus** untuk subfolder `pre-migration` di dalam `dataDir`.

**Tes:**
- Rust: `is_valid_date_stamp("2026-12-09")` true; `"2026-12-9"`, `"../../x"` false. `select_files_to_delete` dari 9 file pola + `catatan.txt` + `haven_backup_2026-12-01.tmp.db`, `keep=7` → mengembalikan tepat 2 file **tertua** yang cocok pola, tanpa file asing.
- TS `syncIndicator.test.ts`: status `error:BACKUP_DIR_NOT_FOUND` → `warning`; folder diset, ok, `lastBackupAt` hari ini, sumber `not_configured` → `healthy`; folder tidak diset → `neutral`; sumber `error` → `warning`.

**DoD:**
- [ ] Ikon awan netral. Klik → popover dengan 2 seksi. Seksi External Sync menampilkan 3 sumber "Milestone 2".
- [ ] `Pilih folder` → pilih mis. `E:\OneDrive\HavenBackup` → `Backup Snapshot` → toast sukses, file `haven_backup_2026-12-09.db` muncul, dan ikon awan berubah hijau sage.
- [ ] Buka file backup di DB Browser → data lengkap, `PRAGMA integrity_check` = ok.
- [ ] Klik `Backup Snapshot` lagi di hari yang sama → tetap **satu** file untuk hari ini (tertimpa), tanpa sisa `.tmp.db`.
- [ ] Taruh 8 file dummy `haven_backup_2026-11-2X.db` + `catatan.txt` → backup → hanya 7 file pola tersisa, `catatan.txt` utuh.
- [ ] Rename folder backup → `Backup Snapshot` → toast "Folder backup tidak ditemukan…" dan titik peringatan amber di ikon awan. App tidak crash.
- [ ] `Export JSON` → dialog simpan → file JSON berisi `format`, `schemaVersion: 1`, dan 10 tabel.
- [ ] Restart app keesokan hari (atau set `backup.last_at` ke kemarin) → dalam ±10 detik snapshot otomatis terbuat.
- [ ] Gate hijau (`cargo test` mencakup backup).

**Commit:** `feat(sync): add VACUUM INTO rolling backup, JSON export and unified sync & health hub popover with M2 integration stubs`

#### Step 1.5e — *Kalibrasi Malam* + Modal `Selesaikan Hari`

**Tujuan tunggal:** Ritual malam: skor energi/fokus, 1 kemenangan, lalu modal pembersihan sisa tugas + catatan penyesuaian besok, ditutup snapshot backup.
- **In-scope:** `reviewsRepo.getReview/upsertReview`, `tasksRepo.listUnfinishedForClose/deferToTomorrow/returnToBacklog`, `DotRating`, `EveningCalibrationCard`, `CloseDayDialog`, `useDebouncedCallback`.
- **Out-of-scope:** arsip review & laporan mingguan (M3).

**File:** `[NEW]` `src/features/review/EveningCalibrationCard.tsx` · `CloseDayDialog.tsx` · `src/components/ui/DotRating.tsx` · `src/hooks/useDebouncedCallback.ts` · `[MODIFY]` `src/db/repos/reviewsRepo.ts` · `src/db/repos/tasksRepo.ts` · `src/features/review/useReview.ts` · `HomePage.tsx`

**Teknis:**
- [ ] `reviewsRepo.getReview(date)` · `upsertReview(date, patch: Partial<Pick<DailyReview,'energyScore'|'focusScore'|'dailyWin'|'adjustmentNote'|'closedAt'>>)` → `INSERT … ON CONFLICT(review_date) DO UPDATE SET <hanya kolom di patch> , updated_at=excluded.updated_at, deleted_at=NULL` (nama kolom dari whitelist, nilai di-bind).
- [ ] `tasksRepo`:
  - `listUnfinishedForClose(today): Promise<TaskWithProject[]>` (`is_done=0 AND due_date <= $1 AND priority IN ('MIT','Reguler')`)
  - `deferToTomorrow(id, today)` (`due_date = addDays(today,1)`, prioritas tetap)
  - `returnToBacklog(id)` (`due_date=NULL`, `priority = CASE WHEN project_id IS NULL THEN 'Inbox' ELSE 'Reguler' END`)
- [ ] `DotRating`: `role="radiogroup"`, 5 titik 14px (`bg-sage` terisi, `bg-sand` kosong), panah kiri/kanan, label `Energi`/`Fokus`, nilai `(4/5)`.
- [ ] `EveningCalibrationCard`:
  - Header "KALIBRASI MALAM".
  - Energi & Fokus (simpan langsung saat diklik).
  - Input "1 kemenangan hari ini…" (maks 200, autosave debounce 600 ms + saat blur, indikator kecil "Tersimpan").
  - Tombol full-width `Selesaikan Hari` (primary). Jika `closedAt` hari ini ada → teks "Hari ditutup pukul 21:43" dan tombol menjadi `Tutup Ulang Hari` (soft).
- [ ] `CloseDayDialog`:
  - Langkah 1 — daftar `listUnfinishedForClose`. Tiap baris punya 3 tombol: `Geser ke Besok`, `Kembalikan ke Proyek` (atau `Kembalikan ke Inbox` jika tanpa proyek), `Hapus`. Ada counter "Sisa {n} tugas perlu keputusan".
  - Langkah 2 — textarea "Catatan penyesuaian untuk besok (1 kalimat)" (maks 280), terisi otomatis jika sudah ada.
  - Tombol `Tutup Hari` **disabled sampai n = 0**.
  - Konfirmasi: `upsertReview(today, { adjustmentNote, closedAt: nowIso() })` → `runBackup('close-day')` → toast "Hari ditutup. Snapshot tersimpan." / "Hari ditutup. Atur folder backup lewat ikon awan." / pesan error backup → `invalidate.all()`.

**DoD:**
- [ ] Kartu Kalibrasi tampil di dasar kolom kanan. Klik titik energi ke-4 → `(4/5)` tersimpan dan tetap setelah restart. Ketik kemenangan → indikator "Tersimpan".
- [ ] Dengan 2 MIT belum selesai + 1 overdue → `Selesaikan Hari` → modal menampilkan 3 tugas dan `Tutup Hari` disabled. `Geser ke Besok` satu, `Kembalikan ke Proyek` satu, `Hapus` satu → counter 0 dan tombol aktif.
- [ ] Isi catatan "Review data sebelum meeting jam 09:30." → `Tutup Hari` → toast + file backup hari ini diperbarui. Kartu menampilkan "Hari ditutup pukul …".
- [ ] Majukan jam Windows ke esok pagi (atau tunggu) → **tanpa restart**: kartu *Catatan Hari Ini* menampilkan kutipan itu dengan "dari review semalam", tugas yang digeser muncul di Pendukung/MIT hari itu, dan Kalibrasi kembali kosong untuk hari baru.
- [ ] Gate hijau.

**Commit:** `feat(review): add evening calibration card and close-day cleanup dialog with adjustment note and snapshot`

> **🎯 CHECKPOINT UTAMA M1 — Aplikasi siap dipakai kerja harian.** Jalankan uji ritual (§7.3) sebelum masuk M2.

---

## 7. Verification Plan

### 7.1 Automated (wajib hijau di akhir setiap step)
```powershell
npm run typecheck                                        # tsc --noEmit, strict
npm run test                                             # vitest run (lib/*.test.ts, TZ=Asia/Makassar)
cargo test --manifest-path src-tauri/Cargo.toml          # timer.rs, backup.rs
cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings   # mulai 1.2a
npm run tauri dev                                        # jendela terbuka tanpa error konsol/terminal
```
Ringkasan unit test akhir M1: `dates`, `monthGrid`, `hijri`, `eventBar`, `validation`, `taskBuckets`, `timerMath`, `projectMath`, `habitMath`, `syncIndicator` (TS), serta `tooltip_text`, `is_valid_date_stamp`, `select_files_to_delete` (Rust).

### 7.2 Design QA (di checkpoint 0.1 dan 1.5e)
- Gate kontras `ux-ui-gates` untuk semua pasangan token teks/latar. Angka yang dilaporkan **hanya** hasil ukur gate.
- Cek manual keyboard: semua kontrol bisa dijangkau `Tab`, focus ring terlihat, `Esc` menutup dialog/popover, dan dialog mengembalikan fokus ke pemicu.
- Tidak ada emoji. Semua ikon dari lucide.

### 7.3 Uji ritual harian (Checkpoint M1, manual, ±10 menit)
1. **Pagi:** buka app → baca Catatan Hari Ini → cek agenda kiri → angkat 3 tugas ke MIT (dari Inbox/Next Action proyek).
2. **Siang:** `▶` MIT 25m → tutup ke tray → kerja di app lain → tangkap ide dengan `Ctrl+Alt+K` → `Enter` → `Esc` → Toast saat selesai → centang MIT.
3. **Malam:** centang habit + isi metrik → skor energi/fokus + kemenangan → `Selesaikan Hari` → bereskan sisa tugas → catatan besok → snapshot tersimpan, ikon awan hijau.
4. **Besok pagi:** Catatan Hari Ini muncul, ada file backup baru, dan Reminder Hub akurat.

### 7.4 Peta cakupan spesifikasi → step
| Persyaratan (`tech_spec`/blueprint) | Step |
|---|---|
| Tauri v2 + React + TS + Tailwind, token 5 warna, font, grid 24/52/24 | 0.1 |
| Top bar: logo, 7 tab, Focus Mode, pill timer, notifikasi, `[☁]`, settings | 0.2 (+1.3a, 1.5b, 1.5d) |
| SQLite `%LOCALAPPDATA%`, WAL/FK/busy_timeout, 10 tabel + indeks, `schema_migrations`, repo helper | 0.3 |
| Mini-kalender, sorotan, titik event, Hijriah | 1.1a |
| Agenda vertikal + batang status + `+ Tambah Event` lokal | 1.1b |
| Quick Capture, `Ctrl+K` in-app, `Ctrl+Alt+K` global, `Esc` hide | 1.2a |
| Maks 3 MIT, prioritas/estimasi/centang, Pendukung collapsible, Overdue | 1.2b |
| Timer 25/50 timestamp, Toast, suara + mute, `focus_sessions`, `actual_minutes` | 1.3a |
| Close-to-tray, klik kiri toggle, tooltip dinamis, menu Open/Pause-Resume/Quit | 1.3b |
| Kartu proyek 2 kolom, filter, CRUD, health, progres otomatis, Next Action | 1.4 |
| Catatan Hari Ini dari review kemarin | 1.5a |
| Reminder Hub live (Overdue, Deadline, Email Aksi, Proyek Berisiko) | 1.5b |
| Habit Hari Ini + metrik + konsistensi 30 hari + grup rutinitas | 1.5c |
| `VACUUM INTO` rotasi 7 hari, Export JSON, popover `[☁]` + indikator | 1.5d |
| Kalibrasi Malam + `Selesaikan Hari` (Geser/Kembalikan/Hapus) | 1.5e |
| Kontrak M2 (`CalendarProvider`, `EmailProvider`, sync registry, cache tables, commands) | §5.2, §5.5 (stub 1.5d) |
| Routing tab M3 + settings registry | §5.6 (0.2, 0.3) |
| Restore + `integrity_check` | kontrak §4.3/§5.2 → implementasi M3 (Open Question #2) |

---

## Penutup & Kesiapan Eksekusi

Rencana implementasi **Milestone 0 (Step 0.1–0.3)** dan **Milestone 1 (Step 1.1–1.5)** telah lengkap beserta kontrak ekstensi untuk **Milestone 2** dan **Milestone 3**. Eksekusi coding akan dimulai dari **Pre-Flight Checklist (§1)** dan **Step 0.1** setelah 3 poin pada bagian **Open Questions** dikonfirmasi dan rencana ini disetujui.
