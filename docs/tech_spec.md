# Technical Specification — HAVEN (Windows Desktop App)

Dokumen ini mengunci seluruh keputusan arsitektur teknis, stack teknologi, integrasi data, skema database SQLite, keamanan privasi, serta peta jalan implementasi **Micro-Incremental** untuk membangun **HAVEN**.

> **Acuan Produk & UI (Final — Jangan Diubah):** Seluruh konsep 4 modul, tata letak asimetris **24% – 52% – 24%**, dan palet warna **Warm Organic Minimalism** (`#f7f2e8`, `#e1ddc8`, `#b1c9a3`, `#8fb28b`, `#2C362E`) mengacu pada [blueprint_dashboard_produktivitas.md](./blueprint_dashboard_produktivitas.md).

---

## 1. Tech Stack & Arsitektur Tauri v2 (*Thin-Rust Shell*)

Prinsip utama: **mayoritas logika UI, state management, dan CRUD berjalan di TypeScript/React**, sementara layer Rust dijaga seminimal mungkin hanya untuk kemampuan native Windows yang tidak bisa dilakukan langsung dari WebView2.

| Lapisan | Teknologi | Alasan & Peran |
| :--- | :--- | :--- |
| **Desktop Shell** | **Tauri v2** (WebView2 native Windows) | Footprint RAM sangat ringan (<50 MB), native `.exe`, mendukung System Tray, Global Shortcut, dan akses proses lokal Windows. |
| **Frontend UI** | **React 18+ / Vite / TypeScript** | Render CSS Grid 24%–52%–24% tanpa *layout hack*, hot-reload cepat, dan *type-safety* penuh untuk skema SQLite. |
| **Styling & Ikon** | **Tailwind CSS** + `lucide-react` | Implementasi *design tokens* Warm Organic Minimalism (`12px–14px` radius, warna kustom) secara konsisten. |
| **Kalender Hijriah** | Native `Intl.DateTimeFormat('id-ID-u-ca-islamic-umalqura')` | Sub-label Hijriah di mini-kalender tanpa dependensi library eksternal tambahan. |
| **Database Lokal** | **SQLite** via `tauri-plugin-sql` | 100% lokal, transaksi ACID, query cepat, 0 ketergantungan server cloud. |
| **Plugin Resmi Tauri v2** | `tauri-plugin-sql`, `tauri-plugin-http`, `tauri-plugin-global-shortcut`, `tauri-plugin-notification`, `tauri-plugin-dialog`, `tauri-plugin-fs` | Meminimalkan kode Rust kustom untuk SQL, HTTP `.ics`/AI, shortcut global, Windows Toast, dan dialog folder backup. |
| **Grafik (Milestone 3)** | `recharts` (atau Chart.js ringan) | Dipasang hanya saat masuk Milestone 3 (Tab Analytics) agar bundle awal tetap ramping. |

### Batas Tanggung Jawab Kode Rust Kustom (Minimalis)
Kode Rust di `src-tauri/src/` menangani integrasi desktop berikut.
1. **System Tray & Window Lifecycle:** Close-to-tray (`X` menyembunyikan jendela), klik kiri toggle show/hide, tooltip status timer dinamis, dan menu klik kanan (`Open Dashboard`, `Pause/Resume Timer`, `Quit`).
2. **Background Timer Coordinator:** Menjaga akurasi hitung mundur saat WebView2 tersembunyi di tray (anti-throttling) dan memicu event selesai sesi.
3. **SQLite Snapshot & Restore Aman:** Command `backup_database(dest_dir)` menggunakan SQLite `VACUUM INTO` + rotasi 7 hari, serta `restore_database(src_path)` dengan gerbang validasi `PRAGMA integrity_check`.
4. **Silent Outlook COM Bridge:** Menjalankan skrip PowerShell mini secara senyap (`CREATE_NO_WINDOW = 0x08000000`, paksa stdout `UTF-8`) untuk tarik Inbox 48 jam & membuka email asli via `EntryID`.
5. **Windows Credential Manager:** Menyimpan/membaca/menghapus BYOK API key (opsional) menggunakan crate `keyring` agar kunci API tidak pernah tersimpan *plaintext* di SQLite.
6. **Sinkronisasi Google Drive:** OAuth desktop, kredensial sesi di Windows Credential Manager, dan snapshot data Haven per akun.

### Setup login Google untuk Haven desktop

1. Buat proyek Google Cloud `Haven` di akun Google kedua dan aktifkan **Google Drive API**. Paket Standard Tier cukup untuk penggunaan awal.
2. Di **Google Auth Platform**, atur **Branding** dan **Audience**. Pakai **External / Testing** selama pengembangan, lalu tambahkan akun Google yang akan dipakai untuk mencoba Haven sebagai **Test user**.
3. Pada **Data Access**, konfigurasikan scope OpenID, email, dan `https://www.googleapis.com/auth/drive.appdata`. Di **Clients**, buat OAuth client **Desktop app** dan unduh JSON-nya.
4. Di perangkat Windows yang akan mencoba Haven, simpan berkas itu sebagai `%LOCALAPPDATA%\com.haven.app\google-oauth.json`. Panel **Google Drive** di ikon awan menampilkan lokasi yang dicari Haven. Untuk build yang menyertakan konfigurasi, set `HAVEN_GOOGLE_CLIENT_ID` dan `HAVEN_GOOGLE_CLIENT_SECRET` di lingkungan build. Simpan berkas kredensial di luar repositori.
5. Mulai ulang Haven jika berkas konfigurasi ditambahkan saat aplikasi sedang berjalan. Buka panel **Google Drive** dan pilih **Masuk dengan Google**. Centang opsi salin data lokal jika ingin mengisi profil baru dari perangkat ini. Masuk dengan akun yang sama di perangkat berikutnya dan pilih versi Drive untuk pemulihan pertama.

Haven menyimpan task, proyek, habit, log habit dan belajar, catatan cepat, review, serta riwayat fokus sebagai snapshot JSON berversi di folder aplikasi Drive. Snapshot dibatasi hingga 5 MB. Path lokal, timer aktif, kredensial, serta cache email dan kalender tetap di perangkat. Jika perangkat dan Drive sama-sama berubah, riwayat Drive dipertahankan dan Haven membuat cadangan SQLite lokal di folder `pre-drive-sync` sebelum menerapkan versi Drive. Profil lokal dibuka kembali saat pengguna keluar dari Google.

Dalam mode **External / Testing**, refresh token dengan scope Drive berlaku tujuh hari. Profil Google tetap dapat dibuka secara offline dan akun yang sama bisa dihubungkan kembali dari panel.

---

## 2. Prasyarat & Setup Toolchain Windows (Pre-Coding)

Hasil pengecekan mesin saat ini: **Node.js**, **npm**, **Git**, dan **Python 3.13** sudah terpasang. Komponen yang perlu dipasang sebelum Milestone 0 adalah **Rust/Cargo** dan **Visual Studio C++ Build Tools** (WebView2 umumnya sudah bawaan Windows 10/11).

### A. Konfigurasi Cache Cargo/Rustup di Luar Drive C (Opsional — Hemat Ruang C:)
Jalankan di PowerShell **sebelum** menginstal `rustup` (ganti `D:\dev\rust` sesuai drive pilihan, mis. `D:` atau `E:`):

```powershell
# Set Environment Variables permanen (User scope)
[Environment]::SetEnvironmentVariable("CARGO_HOME", "D:\dev\rust\.cargo", "User")
[Environment]::SetEnvironmentVariable("RUSTUP_HOME", "D:\dev\rust\.rustup", "User")

# Tambahkan bin Cargo ke PATH User
$currentPath = [Environment]::GetEnvironmentVariable("Path", "User")
if ($currentPath -notlike "*D:\dev\rust\.cargo\bin*") {
    [Environment]::SetEnvironmentVariable("Path", "$currentPath;D:\dev\rust\.cargo\bin", "User")
}
```
> Tutup dan buka ulang terminal PowerShell agar variabel lingkungan terbaca sebelum menjalankan installer.

### B. Instalasi Visual Studio C++ Build Tools & Rust
1. **MSVC Build Tools:** Unduh **Build Tools for Visual Studio 2022** (atau via `winget install Microsoft.VisualStudio.2022.BuildTools`), lalu centang workload **"Desktop development with C++"** (otomatis mencakup *MSVC v143 C++ x64/x86 build tools* dan *Windows 10/11 SDK*).
2. **Rustup:** Unduh `rustup-init.exe` dari [rustup.rs](https://rustup.rs) (atau `winget install Rustlang.Rustup`) dan pilih instalasi default (`x86_64-pc-windows-msvc`).

### C. Checklist Verifikasi Cepat
Jalankan di PowerShell baru sebelum memulai Step 0.1:
```powershell
rustc --version
cargo --version
echo $env:CARGO_HOME
echo $env:RUSTUP_HOME
node -v
npm -v
```
Semua perintah harus mengembalikan versi tanpa error, dan `$env:CARGO_HOME` mengarah ke drive non-C yang dipilih.

---

## 3. Perilaku Shortcut, Live Focus Timer & System Tray

### A. Pola Shortcut Hybrid (1 Jendela Utama — Tanpa Floating Window Terpisah)
- **`Ctrl+K` (In-App Only):** Hanya aktif saat jendela *Haven* dalam kondisi fokus. Membuka Command Palette / langsung memfokuskan kursor ke *Inline Quick Capture Bar*. Sengaja tidak dibuat global agar **tidak bentrok** dengan `Ctrl+K` di Outlook, Excel, Browser, atau VS Code.
- **`Ctrl+Alt+K` (Global Shortcut via `tauri-plugin-global-shortcut`):** Dapat ditekan dari aplikasi Windows mana pun untuk memunculkan (*show & focus*) jendela utama dari System Tray dan langsung memfokuskan input *Quick Capture*. Menekan `Esc` setelah selesai akan menyembunyikan jendela kembali ke Tray.

### B. System Tray & Close-to-Tray
- Menekan tombol **`X`** pada jendela hanya memanggil `window.hide()` ke Windows System Tray sehingga Focus Timer dan jadwal sync tetap berjalan di latar belakang.
- **Klik Kiri Ikon Tray:** Toggle *show/hide* jendela utama.
- **Tooltip Ikon Tray:** Menampilkan status timer berjalan (mis. `Haven — Fokus: 18:42 (Finalisasi data)` atau `Haven — Siap`).
- **Menu Klik Kanan Tray:**
  - `Open Dashboard`
  - `Pause / Resume Timer`
  - `Quit` (satu-satunya cara keluar penuh dari aplikasi).

### C. Focus Timer Anti-Throttling
- Perhitungan waktu **tidak** mengandalkan `setInterval` murni di JS (yang rentan melambat saat WebView2 tersembunyi di tray).
- Timer menyimpan timestamp target **`end_timestamp_ms`** dan menghitung sisa waktu secara presisi (`Math.max(0, end_timestamp_ms - Date.now())`), dipadukan dengan *background ticker* ringan di Rust saat jendela tersembunyi.
- Saat mencapai `00:00`:
  1. Memunculkan **Windows Toast Notification** native (`tauri-plugin-notification`).
  2. Memutar suara lonceng halus (tersedia toggle *mute* di Settings).
  3. Otomatis mencatat log durasi ke tabel `focus_sessions` dan menambahkan `actual_minutes` ke tugas aktif (jika ada tugas yang ditautkan).

---

## 4. Strategi Integrasi Data Eksternal & Email Digest 2-Lapis

Seluruh integrasi eksternal dirancang **bebas hambatan izin IT kantor** (0 Azure AD App Registration, 0 Microsoft Graph Admin Consent, 0 Google Cloud OAuth setup) dan tetap beroperasi penuh secara *offline* dengan cache SQLite.

### A. Kalender Terpadu (Outlook Kerja + Google Pribadi) — Dual `.ics` Feed
- **Sumber Data:** Kedua kalender (Outlook kantor & Google Calendar pribadi) menggunakan tautan `.ics` privat yang dikonfigurasi user di Settings.
- **Mekanisme Penarikan:** Tauri menarik feed via `tauri-plugin-http`, mem-parsing standar iCalendar (`VEVENT`, `SUMMARY`, `DTSTART`/`DTEND` dengan normalisasi zona waktu lokal, `LOCATION`/URL Teams/Meet, ekspansi `RRULE` untuk rapat berulang), lalu menyimpannya ke `calendar_events_cache`.
- **Deteksi Status Visual Kolom Kiri:**
  - `source = 'outlook'` + status `CONFIRMED` / `ACCEPTED` → batang vertikal solid `#8fb28b`.
  - `source = 'outlook'` + status `TENTATIVE` / `NEEDS-ACTION` → batang vertikal arsir diagonal (*striped*).
  - `source = 'google'` → batang vertikal solid abu-zaitun/biru redup.
- **Lapisan Kalender Lokal (`+ Event`):** Karena feed `.ics` bersifat *read-only*, tombol `+ Tambah Event` menyimpan acara ke `calendar_events_cache` dengan `source = 'local'`, yang dirender menyatu secara kronologis dengan agenda `.ics`.

### B. Email 48 Jam Terakhir — Classic Outlook Local COM Bridge
- **Cakupan v1:** Khusus membaca dari **Classic Outlook Desktop yang sedang aktif/terbuka** di Windows (tidak membangun konektor IMAP, Graph API, atau Power Automate dulu).
- **Arsitektur Adapter:** Logika penarikan dibungkus di balik interface `EmailProvider` (`fetchRecentEmails(hours)`, `openOriginalEmail(entryId)`) agar mudah ditambah konektor baru di masa depan tanpa mengubah skema SQLite atau UI Digest.
- **Aturan Teknis Eksekusi COM di Tauri v2:**
  - Rust menjalankan skrip PowerShell mini secara senyap dengan flag Windows **`CREATE_NO_WINDOW` (`0x08000000`)** dan memaksa `[Console]::OutputEncoding = [System.Text.Encoding]::UTF8` agar tidak ada jendela terminal berkedip atau karakter rusak.
  - **Attach-Only (`GetActiveObject("Outlook.Application")`):** Tidak memaksa membuka aplikasi Outlook jika sedang ditutup. Jika Outlook tidak berjalan, sistem melakukan *graceful fallback* dengan menampilkan data cache terakhir dari SQLite disertai indikator status lembut.
  - **Query Ringan:** Membaca folder Inbox (`olFolderInbox`) dengan filter `.Restrict("[ReceivedTime] >= '...'")` untuk rentang 48 jam terakhir, memangkas `PlainText Body` pada batas wajar (mis. maks 4.000 karakter sebelum pembersihan), dan mengambil properti native: `EntryID`, `ConversationID`, `MessageClass`, `SenderName`, `SenderEmailAddress`, `Subject`, `ReceivedTime`, `To`, `CC`, `Importance`, `FlagStatus`, `HasCalendarAttachment`.
  - **Deep-Link "Buka Email Asli":** Menggunakan `EntryID` tersimpan untuk memanggil `Namespace.GetItemFromID(EntryID).Display()` agar jendela pesan asli langsung muncul di Classic Outlook.

### C. Pemrosesan Email Digest 2-Lapis (0 MB RAM Ekstra, Privasi Kantor Terjaga)

#### Lapis 1 — *Outlook-Native Smart Extractive* (Default Otomatis, 100% Lokal, Anti-Halusinasi)
1. **Thread Deduplication:** Mengelompokkan email berdasarkan `ConversationID` sehingga 1 rantai balasan panjang cukup tampil sebagai 1 kartu digest (mengambil pesan terbaru + jumlah pesan dalam thread).
2. **Metadata-First Classification:**
   - **`Schedule`:** Deteksi otomatis dari `MessageClass` (`IPM.Schedule.Meeting.*`) atau lampiran `.ics`.
   - **`Action Required` vs `FYI`:** Skor berbobot dari posisi user di `To:` vs `CC:`, `FlagStatus`/`Importance`, keberadaan tanda tanya (`?`), serta kamus frasa permintaan/approval/tenggat Bahasa Indonesia & Inggris (*mohon review, approval, tolong kirim, deadline, paling lambat, please confirm, action required*, dll.).
3. **Corporate Noise Stripper + Extractive Summary:**
   - Menghapus blok *quoted reply* (`From: ... Sent: ...`, `-----Original Message-----`), salam pembuka/penutup standar, *signature* kantor, dan *legal disclaimer*.
   - Menjalankan *sentence scoring* lokal untuk mengekstrak **1–2 kalimat inti** berisi permintaan, keputusan, atau tenggat secara *verbatim* (0 halusinasi, tidak terpotong di basa-basi pembuka).

#### Lapis 2 — *Selective Masked AI On-Demand* (Opsional Per Kartu, Tidak Auto-Send)
- **Trigger Manual:** Tidak pernah mengirim email 48 jam secara otomatis ke cloud. User menekan tombol **`Ringkas AI`** hanya pada kartu email tertentu yang panjang/kompleks.
- **Local PII Masking & Unmasking Engine:**
  - Sebelum teks keluar dari laptop, mesin lokal mengganti alamat email, nomor telepon, nominal angka/biaya sensitif, dan daftar **`custom_sensitive_keywords`** buatan user di Settings menjadi token sementara (`[EMAIL_1]`, `[NOMINAL_1]`, `[ENTITAS_1]`).
  - Saat ringkasan kembali, token tersebut otomatis di-*unmask* secara lokal di layar.
- **2 Mode Ringan di Settings:**
  1. **1-Click Copy Masked Prompt** *(default tanpa API key)*: menyalin prompt terstruktur yang sudah disamarkan ke clipboard agar bisa ditempel manual jika diperlukan.
  2. **BYOK Lightweight Cloud API** *(opsional)*: memanggil model cepat (Gemini Flash / OpenAI mini) via `tauri-plugin-http` dengan API key pribadi yang disimpan aman di **Windows Credential Manager**.

---

## 5. Skema Database SQLite, Penyimpanan & Unified Sync Hub

### A. Lokasi File & Konfigurasi Anti-Korup
- **Lokasi DB Aktif:** `%LOCALAPPDATA%\com.haven.app\haven.db` (dilarang menaruh DB hidup langsung di dalam folder sinkronisasi OneDrive/Google Drive).
- **PRAGMA Wajib pada Setiap Koneksi:**
  ```sql
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
  ```
- **Konvensi Siap-Ekspansi (Undo & Future Sync):** Seluruh tabel data memakai **`id TEXT PRIMARY KEY` (UUID/ULID)**, timestamp ISO-8601 UTC (`created_at`, `updated_at`), dan `deleted_at TEXT NULL` (*soft delete*).

### B. Skema Tabel SQLite (DDL Inti)

```sql
-- 0. Versi Migrasi Skema
CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);

-- 1. Proyek Aktif & Siklus Hidup
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Kerja', 'Pribadi')),
  lifecycle_status TEXT NOT NULL DEFAULT 'Aktif' CHECK (lifecycle_status IN ('Ide', 'Aktif', 'Ditunda', 'Selesai')),
  health_status TEXT NOT NULL DEFAULT 'Aman' CHECK (health_status IN ('Aman', 'Berisiko', 'Terhambat')),
  blocker_note TEXT,
  deadline TEXT, -- YYYY-MM-DD
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

-- 2. Tugas (MITs, Pendukung, Inbox, Proyek)
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  source_email_id TEXT REFERENCES email_digests(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'Inbox' CHECK (priority IN ('MIT', 'Reguler', 'Inbox')),
  importance TEXT NOT NULL DEFAULT 'Med' CHECK (importance IN ('High', 'Med', 'Low')),
  due_date TEXT, -- YYYY-MM-DD
  est_minutes INTEGER DEFAULT 30,
  actual_minutes INTEGER DEFAULT 0,
  is_done INTEGER NOT NULL DEFAULT 0 CHECK (is_done IN (0, 1)),
  completed_at TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

-- 3. Log Sesi Focus Timer
CREATE TABLE IF NOT EXISTS focus_sessions (
  id TEXT PRIMARY KEY,
  task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
  planned_minutes INTEGER NOT NULL,
  actual_minutes INTEGER NOT NULL,
  started_at TEXT NOT NULL,
  ended_at TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 1 CHECK (completed IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

-- 4. Definisi Kebiasaan (Habits)
CREATE TABLE IF NOT EXISTS habits (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  target_per_week INTEGER NOT NULL DEFAULT 5,
  routine_time TEXT NOT NULL DEFAULT 'Pagi' CHECK (routine_time IN ('Pagi', 'Siang', 'Malam')),
  target_metric REAL,
  unit TEXT, -- mis. 'km', 'm', 'L', 'hlm'
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

-- 5. Log Harian Kebiasaan
CREATE TABLE IF NOT EXISTS habit_logs (
  id TEXT PRIMARY KEY,
  habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  log_date TEXT NOT NULL, -- YYYY-MM-DD
  completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1)),
  metric_value REAL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  UNIQUE(habit_id, log_date)
);

-- 6. Log Eksplorasi Keterampilan (Skill Log)
CREATE TABLE IF NOT EXISTS skill_logs (
  id TEXT PRIMARY KEY,
  topic TEXT NOT NULL,
  source_material TEXT,
  duration_minutes INTEGER DEFAULT 0,
  key_takeaway TEXT,
  log_date TEXT NOT NULL, -- YYYY-MM-DD
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

-- 7. Kalibrasi & Evaluasi Harian (Daily Review)
CREATE TABLE IF NOT EXISTS daily_reviews (
  id TEXT PRIMARY KEY,
  review_date TEXT NOT NULL UNIQUE, -- YYYY-MM-DD
  energy_score INTEGER CHECK (energy_score BETWEEN 1 AND 5),
  focus_score INTEGER CHECK (focus_score BETWEEN 1 AND 5),
  daily_win TEXT,
  adjustment_note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

-- 8. Cache & Triage Rangkuman Email 48 Jam
CREATE TABLE IF NOT EXISTS email_digests (
  id TEXT PRIMARY KEY,
  entry_id TEXT NOT NULL UNIQUE, -- Outlook EntryID untuk GetItemFromID().Display()
  conversation_id TEXT,
  thread_count INTEGER NOT NULL DEFAULT 1,
  sender_name TEXT NOT NULL,
  sender_email TEXT,
  subject TEXT NOT NULL,
  received_at TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Action', 'FYI', 'Schedule')),
  extractive_summary TEXT NOT NULL,
  ai_summary TEXT, -- Diisi hanya saat user klik "Ringkas AI" (Lapis 2)
  triage_status TEXT NOT NULL DEFAULT 'pending' CHECK (triage_status IN ('pending', 'task_created', 'archived')),
  linked_project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

-- 9. Cache Kalender (.ics & Acara Lokal)
CREATE TABLE IF NOT EXISTS calendar_events_cache (
  id TEXT PRIMARY KEY,
  external_uid TEXT, -- UID dari .ics (NULL jika source = 'local')
  source TEXT NOT NULL CHECK (source IN ('outlook', 'google', 'local')),
  title TEXT NOT NULL,
  location TEXT,
  meeting_url TEXT,
  start_time TEXT NOT NULL, -- ISO-8601
  end_time TEXT NOT NULL,   -- ISO-8601
  is_all_day INTEGER NOT NULL DEFAULT 0,
  response_status TEXT NOT NULL DEFAULT 'confirmed' CHECK (response_status IN ('confirmed', 'tentative', 'declined')),
  last_synced TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

-- 10. Pengaturan Aplikasi (Key-Value — tanpa API key sensitif)
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Index Performa Utama
CREATE INDEX IF NOT EXISTS idx_tasks_due_done ON tasks(due_date, is_done) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_habit_logs_date ON habit_logs(log_date) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_calendar_start ON calendar_events_cache(start_time) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_email_received ON email_digests(received_at DESC) WHERE deleted_at IS NULL;
```

> **Catatan Progres Proyek:** Persentase progres proyek (`progress_pct`) dihitung dinamis melalui query agregasi dari rasio tugas anak `is_done = 1` dibanding total tugas aktif dalam proyek tersebut (`deleted_at IS NULL`) agar selalu akurat tanpa risiko *desync*.

### C. Strategi Auto-Backup (`VACUUM INTO`) & Restore Aman
- **Mekanisme Snapshot:** Menggunakan SQLite **`VACUUM INTO '<dest_dir>\haven_backup_YYYY-MM-DD.db'`** dari command Rust untuk menghasilkan 1 file `.db` konsisten tanpa mengunci WAL.
- **Jadwal & Rotasi:** Berjalan otomatis 1x sehari (dan saat tombol `Selesaikan Hari` dieksekusi) ke folder pilihan user (mis. folder OneDrive/Google Drive lokal), dengan **rotasi otomatis 7 hari terakhir** (*rolling backup*).
- **Export & 1-Click Restore:** Mendukung ekspor data mentah ke **JSON** serta fitur *1-Click Restore* yang wajib menjalankan **`PRAGMA integrity_check`** pada file sumber sebelum menggantikan DB aktif (dan membuat cadangan otomatis DB saat ini sebelum menimpa).

### D. Peran Ikon `[☁]` di Top Bar (*Unified Sync & Health Hub*)
Klik ikon `[☁]` membuka popover terpadu berisi dua bagian:
1. **External Sync (Data Masuk):** Status & timestamp sinkronisasi terakhir Kalender `.ics` (Outlook & Google) + Classic Outlook Email 48 Jam, beserta tombol 1-klik **`Sync Semua Sekarang`**.
2. **Data Safety (Backup Keluar):** Waktu *snapshot* terakhir + tombol **`Backup Snapshot`** & pintasan **`Export JSON`**.
- **Indikator Warna Ikon:**
  - **Hijau Sage (`#8fb28b`):** Semua sync & backup sehat.
  - **Netral:** Mode offline atau Classic Outlook sedang tertutup (menampilkan cache terakhir).
  - **Titik Peringatan Halus:** Ada kegagalan fetch `.ics` atau backup folder tidak ditemukan.

---

## 6. Peta Jalan Micro-Incremental (4 Milestone, 12 Micro-Steps)

Pendekatan pengembangan menggunakan metode **Micro-Incremental (1 Sesi = 1 Widget/Kapabilitas Jadi)**.

### Aturan Eksekusi untuk `/plan`
1. **Isolasi Ketat:** Jangan menggabungkan beberapa widget dalam 1 langkah eksekusi.
2. **Selalu Runnable:** Setiap Micro-Step wajib berakhir dengan `npm run tauri dev` hijau tanpa error TypeScript/Rust.
3. **Review & Commit Point:** Setiap Micro-Step memiliki *Definition of Done (DoD)* visual (sesuai Warm Organic Minimalism) & fungsional sendiri sebagai titik review sebelum lanjut ke langkah berikutnya.

---

### Milestone 0 — Fondasi & Cangkang Visual
- **Step 0.1 — Scaffolding Tauri v2 + Design Tokens + Kerangka Grid 24%–52%–24%**
  - *DoD:* Proyek Tauri v2 + React + TS + Tailwind jalan via `tauri dev`; token warna (`#f7f2e8`, `#e1ddc8`, `#b1c9a3`, `#8fb28b`, `#2C362E`), font *Inter / Plus Jakarta Sans*, dan kerangka 3 kolom asimetris 24%–52%–24% terender rapi di layar desktop.
- **Step 0.2 — Global Top Bar Haven**
  - *DoD:* Logo Tunas + judul, navigasi tab (`Home`, `Analytics`, `Calendar`, `Tasks`, `Projects`, `Habits`, `Daily Review`), toggle **Focus Mode** (menyembunyikan kolom kiri & kanan dengan transisi halus), placeholder pill Timer (`25:00`), tombol Notifikasi, `[☁]`, dan Settings.
- **Step 0.3 — SQLite Core & Migration Runner**
  - *DoD:* `tauri-plugin-sql` terhubung ke `%LOCALAPPDATA%\com.haven.app\haven.db`, PRAGMA (`WAL`, `foreign_keys`, `busy_timeout`) aktif, seluruh 10 tabel + index terbentuk otomatis via `schema_migrations`, serta helper repository TypeScript siap pakai.

### Milestone 1 — Rakit Halaman Home (1 Langkah = 1 Panel Terhubung SQLite)
- **Step 1.1 — Panel Kiri: Mini-Kalender Bulanan & Agenda Vertikal Lokal**
  - *DoD:* Grid tanggal bulanan, sorotan tanggal aktif (`#8fb28b`), titik penanda event, sub-label tanggal Hijriah, daftar agenda harian/mendatang dari SQLite, dan modal **`+ Tambah Event`** lokal.
- **Step 1.2 — Panel Tengah Atas: Quick Capture (`Ctrl+K` & `Ctrl+Alt+K`) + Top 3 MITs & Supporting Tasks**
  - *DoD:* Inline Quick Capture Bar, shortcut in-app `Ctrl+K` dan global `Ctrl+Alt+K` (`Esc` sembunyikan ke tray), slot maks 3 MITs dengan prioritas/estimasi/centang, daftar Tugas Pendukung collapsible, dan deteksi otomatis tugas *Overdue*.
- **Step 1.3 — Engine Focus Timer & Windows System Tray**
  - *DoD:* Tombol `▶` pada tugas mengaktifkan timer di Top Bar (25/50m), perhitungan timestamp anti-throttling tetap akurat saat close-to-tray (`X`), klik kiri/menu kanan tray berfungsi, Windows Toast + suara halus (bisa di-mute) muncul saat `00:00`, dan durasi otomatis tersimpan ke `focus_sessions` & `tasks.actual_minutes`.
- **Step 1.4 — Panel Tengah Bawah: Kartu Proyek Aktif**
  - *DoD:* Grid 2 kartu menyamping (`Kerja | Pribadi | Semua`), tambah/edit proyek, lencana kesehatan (`Aman`/`Berisiko`/`Terhambat`), kalkulasi progres otomatis dari tugas anak, dan baris *Next Action* dengan tombol 1-klik angkat ke tugas hari ini.
- **Step 1.5 — Panel Kanan (Catatan Hari Ini, Reminder Hub, Habit Hari Ini, Kalibrasi Malam) + Backup `VACUUM INTO` & Popover `[☁]`**
  - *DoD:* Kartu *Catatan Hari Ini* otomatis menarik `adjustment_note` review kemarin, *Reminder Hub* menampilkan hitungan live (Overdue, Deadline Minggu Ini, Email Aksi, Proyek Berisiko), ceklis *Habit Hari Ini* + metrik + skor konsistensi 30 hari, *Kalibrasi Malam* + modal **`Selesaikan Hari`** (pembersihan sisa tugas), serta backup `VACUUM INTO` (rotasi 7 hari) + Export JSON + popover `[☁]`.
  - **🎯 CHECKPOINT UTAMA: Aplikasi siap dipakai kerja harian!**

### Milestone 2 — Integrasi Data Nyata di Home
- **Step 2.1 — Integrasi Dual `.ics` Feed (Outlook Kerja + Google Pribadi)**
  - *DoD:* Input URL `.ics` di Settings, fetch via `tauri-plugin-http`, parser `.ics` (termasuk status `confirmed` vs `tentative` untuk batang solid/arsir di Panel Kiri + `RRULE`), cache SQLite, dan kontrol sync di popover `[☁]`.
- **Step 2.2 — Classic Outlook COM Bridge + Lapis 1 Email Digest (*Smart Extractive*)**
  - *DoD:* Bridge PowerShell senyap (`CREATE_NO_WINDOW`, UTF-8, `GetActiveObject` attach-only, graceful fallback cache), deduplikasi `ConversationID`, klasifikasi native (`Action`, `FYI`, `Schedule`), corporate noise stripper + extractive summary 1–2 kalimat, serta tombol 1-klik **Buka Email Asli** (`EntryID`), **`+ Jadi Tugas`**, **`+ Kaitkan Proyek`**, dan **`Arsipkan`**.
- **Step 2.3 — Lapis 2 Email Digest (*Selective Masked AI On-Demand*)**
  - *DoD:* Mesin Local PII Masking/Unmasking + konfigurasi `custom_sensitive_keywords` di Settings, tombol **`Ringkas AI`** per kartu dengan mode **1-Click Copy Masked Prompt** dan opsi **BYOK Cloud API** (kunci disimpan di Windows Credential Manager).

### Milestone 3 — Tab Sekunder, Analitik & Rilis
- **Step 3.1 — Tab Penuh `Tasks` & Tab Penuh `Projects`**
  - *DoD:* Tampilan manajemen Inbox triage, filter/pencarian tabel tugas lengkap, dan tampilan siklus hidup proyek (`Ide`, `Aktif`, `Ditunda`, `Selesai`) beserta daftar tugas anak di tiap proyek.
- **Step 3.2 — Tab Penuh `Habits`, `Calendar` & `Daily Review`**
  - *DoD:* Matriks habit 7 hari (Senin–Minggu) + form **Log Eksplorasi Keterampilan** (`skill_logs`), tampilan kalender mingguan/bulanan penuh, dan lini masa arsip *Daily Review*.
- **Step 3.3 — Tab `Analytics`, Polishing Akhir & Build `.exe` Windows**
  - *DoD:* Grafik tren konsistensi 30 hari, korelasi skor energi/fokus vs penyelesaian MIT, agregasi laporan mingguan, fitur 1-Click Restore (`PRAGMA integrity_check`), audit performa/visual akhir, dan packaging installer Windows (`.msi` / `.exe`).
