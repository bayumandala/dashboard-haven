# Cetak Biru Dashboard Produktivitas Harian & Pengembangan Diri (*HAVEN*)

Dokumen ini merangkum arsitektur fungsional, sistem desain visual, palet warna, pengaturan tata letak panel asimetris, rincian fitur tiap modul, serta strategi integrasi data untuk sistem **Dashboard Produktivitas Harian (*Personal Command Center*)**.

---

## 1. Prinsip Desain & Tujuan Utama

1. **Kejelasan dalam 5 Detik:** Begitu dibuka di pagi hari, pengguna langsung melihat jadwal, 3 tugas utama, dan email yang butuh tindakan tanpa tenggelam dalam data historis.
2. **Alur Baca Alami (Kiri → Tengah → Kanan):** Menyusun antarmuka berdasarkan ritme kerja: **Waktu & Jadwal (Kiri)** → **Eksekusi & Fokus Utama (Tengah)** → **Pantauan Status, Kebiasaan & Refleksi (Kanan)**.
3. **Pelindung Fokus (*Distraction Shield*):** Integrasi email 48 jam terakhir dan kalender terpadu berfungsi sebagai gerbang penyaring (*triage*), sehingga pengguna tidak perlu bolak-balik membuka aplikasi email atau kalender eksternal saat bekerja fokus.
4. **Input Ringan (< 10 Menit/Hari):** Dirancang agar tetap konsisten dipakai dalam jangka panjang melalui aksi cepat 1-klik dan *Focus Mode* yang dapat menyembunyikan panel samping.

---

## 2. Sistem Desain & Palet Warna (*Warm Organic Minimalism*)

Antarmuka mengusung estetika **Warm Organic Minimalism** yang tenang, hangat, dan nyaman di mata untuk penggunaan jangka panjang di depan layar monitor (menghindari putih murni yang menyilaukan).

### A. Pemetaan Palet Warna
| Kode Warna | Nama & Karakter | Peran di Antarmuka Dashboard |
| :--- | :--- | :--- |
| **`#f7f2e8`** | Warm Cream / Alabaster | Kanvas latar belakang utama (*main background*) dan permukaan kartu utama agar terasa lapang. |
| **`#e1ddc8`** | Soft Sand / Warm Beige | Kontainer panel sekunder, garis pemisah (*divider*) tipis, latar kartu *Catatan Hari Ini*, dan indikator tanggal tidak aktif. |
| **`#b1c9a3`** | Soft Sage Green | Sorotan (*highlight*) aktif lembut, lencana kategori (`Kerja`/`Pribadi`), tombol aksi sekunder (`+ Jadi Tugas`), dan sel terisi pada *habit tracker*. |
| **`#8fb28b`** | Medium Muted Sage | Tombol aksi utama (*Primary CTA* seperti `+ Event`, `+ Tugas`), status tab aktif di *Top Bar*, kotak tanggal terpilih di kalender, dan *progress bar* utama. |
| **`#2C362E`** | Deep Forest Charcoal *(Kontras)* | Warna teks utama, judul modul, angka KPI, dan ikon aktif agar keterbacaan tetap tajam di atas latar krem dan sage. |

### B. Gaya Komponen & Tipografi
* **Tipografi:** Sans-serif geometris modern (*Inter* atau *Plus Jakarta Sans*) dengan hierarki ukuran yang tegas antara judul kartu, daftar tugas, dan sub-teks metadata.
* **Bentuk & Ruang:** Sudut membulat lembut (*border radius* `12px–14px`), bayangan sangat halus (*ultra-subtle shadow*), garis pemisah tipis `#e1ddc8`, dan ruang kosong (*breathing room*) yang lega agar tidak terasa sesak.
* **Indikator Visual Kalender:** Menggunakan batang vertikal tipis di sebelah jam acara—**batang solid `#8fb28b`** untuk agenda kerja terkonfirmasi (Outlook), **batang arsir diagonal (*striped*)** untuk undangan *tentative*/belum direspons, dan **batang solid abu-zaitun/biru redup** untuk agenda pribadi (Google Calendar).

---

## 3. Peta Struktur & Arsitektur Sistem

```text
HAVEN (DASHBOARD PRODUKTIVITAS HARIAN)
│
├── [GLOBAL TOP BAR] (Bilah Navigasi & Kontrol Permanen di Atas)
│   ├── Identitas: Logo Tunas + "HAVEN"
│   ├── Menu Modul: Home | Analytics | Calendar | Tasks | Projects | Habits | Daily Review
│   └── Utilitas Cepat: Timer Fokus (25:00) | Focus Mode (Toggle) | Notifikasi | Cloud Sync | Settings
│
├── [KOLOM KIRI — 24%] ZONA WAKTU (KALENDER VERTIKAL & AGENDA)
│   ├── Mini-Kalender Bulanan (Grid tanggal, sorotan tanggal aktif, titik event, sub-label Hijriah)
│   ├── Daftar Agenda Harian & Mendatang (Integrasi Outlook & Google Calendar)
│   └── Tombol Cepat "+ Tambah Event"
│
├── [KOLOM TENGAH — 52%] ZONA EKSEKUSI UTAMA (AREA FOKUS LUAS)
│   ├── Baris Tangkap Cepat (Inline Quick Capture Bar + Pintasan Ctrl+K)
│   ├── [MODUL 1] Slot 3 Tugas Utama Harian (MITs) & Tugas Pendukung
│   ├── [MODUL 1] Rangkuman Email 48 Jam Terakhir (48-Hour Email Digest)
│   └── [MODUL 2] Kartu Proyek Aktif (Grid 2 Kolom Menyamping: Kerja vs. Pribadi)
│
└── [KOLOM KANAN — 24%] ZONA PANTAUAN, KEBIASAAN & REFLEKSI
    ├── [MODUL 4] Catatan Penyesuaian Hari Ini (Otomatis dari Review Semalam)
    ├── [MODUL 1 & 2] Reminder Hub (Ringkasan Overdue, Deadline, Email Aksi, Proyek Berisiko)
    ├── [MODUL 3] Habit Tracker Hari Ini (Ceklis Cepat + KPI Konsistensi 30 Hari)
    └── [MODUL 4] Kalibrasi Akhir Hari Mini (Skor Energi/Fokus, 1 Kemenangan, Tombol Selesaikan Hari)
```

---

## 4. Pengaturan Panel & Skema Tata Letak (*Overview Layout*)

Halaman utama (*Home / Overview*) menggunakan proporsi **asimetris 24% – 52% – 24%** di bawah *Global Top Bar* agar area eksekusi tengah memiliki ruang horizontal paling luas.

```text
+=======================================================================================================+
| [🌱] HAVEN            [Home]  Analytics  Calendar  Tasks  Projects  Habits  Daily Review              |
|                                                             [⏱ 25:00]  [👁 Focus Mode]  [🔔3] [☁] [⚙] |
+=========================+===================================================+=========================+
|  KOLOM KIRI (24%)       |                 KOLOM TENGAH (52%)                |   KOLOM KANAN (24%)     |
|  KALENDER & AGENDA      |                 AREA FOKUS UTAMA                  |   HUB, HABIT & REVIEW   |
+=========================+===================================================+=========================+
|  <   Desember 2026   >  | [ + Tangkap ide / tugas cepat... (Ctrl+K) ] [+Tgs]| CATATAN HARI INI        |
|  SU MO TU WE TH FR SA   | ------------------------------------------------- | "Review data sebelum    |
|  29 30  1  2  3  4  5   | ZONA EKSEKUSI HARIAN (Top 3 MITs)                 |  meeting jam 09:30."    |
|   6  7  8 [9] 10 11 12  | ( ) Tugas Utama 1       [Kerja]   [High] 45m [▶]  | ----------------------- |
|  13 14 15 16 17 18 19   | ( ) Tugas Utama 2       [Kerja]   [High] 60m [▶]  | REMINDER HUB            |
|  20 21 22 23 24 25 26   | ( ) Tugas Utama 3       [Pribadi] [Med]  30m [▶]  | • Overdue      : 1 tgs  |
|  27 28 29 30 31  1  2   | ▸ Tugas Pendukung Hari Ini (3)                    | • Deadline Mg  : 4 tgs  |
|  29 Jumadil Akhir 1448  | ------------------------------------------------- | • Email Aksi   : 2 msg  |
| ----------------------- | RANGKUMAN EMAIL 48 JAM  [Aksi (2)] [FYI] [Jadwal] | • Proyek Risiko: 1 pry  |
| Rabu, 9 Desember 2026   | • Pengirim A — Intisari poin penting...  [+Tugas] | ----------------------- |
| 09:30 ░ Meeting SCG...  | • Pengirim B — Intisari poin penting...  [+Tugas] | HABIT HARI INI   [86%]  |
|       ░ Ruang Rapat A   | ------------------------------------------------- | [x] Lari Pagi   (5 km)  |
| 14:00 ░ Review Jadwal   | PROYEK AKTIF       [Kerja] [Pribadi] [Semua]      | [ ] Belajar AI  (30 m)  |
|       ░ Online Teams    | +-----------------------+-----------------------+ | [ ] Baca Buku   (20 m)  |
| 15:00 █ Budget Review   | | Proyek Kerja A        | Proyek Pribadi B      | | [x] Hidrasi     (2 L)   |
|       █ Ruang Utama     | | ●●●●●●●○○○ 70% [Aman] | ●●●●○○○○○○ 40% [Rsko] | | ----------------------- |
|                         | | Next: Finalisasi data | Next: Uji prototipe   | | KALIBRASI MALAM         |
| Kamis, 10 Desember 2026 | +-----------------------+-----------------------+ | Energi: ●●●●○ (4/5)     |
| 08:00 █ Briefing Pagi   | | Proyek Kerja C        | Proyek Kerja D        | | Fokus : ●●●●● (5/5)     |
|       █ Lapangan        | | ●●●●●●●●●○ 90% [Aman] | ●●●○○○○○○○ 30% [Aman] | | [ 1 Kemenangan...   ]   |
|                         | | Next: Kirim laporan   | Next: Sinkronisasi    | | [  Selesaikan Hari  ]   |
| [ + Tambah Event      ] | +-----------------------+-----------------------+ |                         |
+=========================+===================================================+=========================+
```

*(Catatan: Tampilan penuh untuk analitik grafik, matriks habit 7 hari, tabel tugas keseluruhan, dan arsip evaluasi mingguan diakses melalui tab masing-masing di Global Top Bar).*

---

## 5. Rincian Lengkap 4 Modul & Daftar Fitur

### Modul 1: Zona Eksekusi Harian (*Kolom Kiri & Kolom Tengah Atas*)
Berfungsi sebagai ruang kerja taktis sejak pagi hingga jam kerja selesai.

| Nama Fitur | Cara Kerja & Logika | Komponen Data / Input | Tampilan Visual / Output |
| :--- | :--- | :--- | :--- |
| **Kalender Vertikal & Agenda Terpadu** | Menggabungkan jadwal kerja (Microsoft/Outlook) dan pribadi (Google Calendar) dalam satu rel vertikal di sisi kiri. | Judul acara, waktu mulai-selesai, sumber kalender, status respons (*confirmed/tentative*), lokasi/link rapat. | Mini-kalender bulanan di atas + garis pemisah + daftar agenda harian & hari mendatang dengan batang status solid/arsir + tombol `+ Event`. |
| **Kotak Tangkap Cepat (*Inline Quick Capture*)** | Menampung ide baru atau tugas mendadak di tengah jam kerja tanpa memutus konsentrasi. | Input teks 1 baris + pintasan `Ctrl+K` + tombol cepat `+ Tugas`. | Baris ramping di puncak kolom tengah yang langsung menyimpan ke antrean *Inbox*. |
| **Slot 3 Tugas Utama Harian (MIT)** | Membatasi prioritas harian maksimal 3 tugas paling berdampak agar energi tidak habis untuk pekerjaan administratif ringan. | Judul tugas, tautan proyek induk, estimasi durasi, status centang. | 3 baris prioritas lebar dengan kotak centang bulat, label jalur, dan tombol `▶` untuk memicu *Timer Fokus*. |
| **Daftar Tugas Pendukung & Detektor *Overdue*** | Menampilkan tugas rutin hari ini (bisa dilipat) serta mendeteksi otomatis tugas terlewat dari hari sebelumnya. | `due_date <= hari_ini` dan status belum selesai. | Daftar periksa ringkas + ringkasan angka *overdue* di *Reminder Hub* kolom kanan. |
| **Pengatur Waktu Sesi Fokus (*Focus Timer*)** | Menjalankan hitung mundur kerja fokus (25/50 menit) dan merekam durasi aktual tiap tugas. | Pilihan tugas aktif dan durasi sesi. | *Pill* timer hidup di *Top Bar* + tombol *Focus Mode* untuk menyembunyikan panel kiri & kanan sementara. |
| **Rangkuman Email 48 Jam (*48h Email Digest*)** | Menarik email 2 hari ke belakang, membuang *noise* (promo/notifikasi), lalu merangkum & mengelompokkannya dengan AI ke dalam 3 kategori: *Action Required*, *FYI*, dan *Schedule*. | Email 48 jam terakhir (pengirim, subjek, isi, tautan pesan asli). | Kartu ringkasan horizontal di kolom tengah dengan tab filter dan tombol 1-klik: **`+ Jadi Tugas`**, **`+ Kaitkan Proyek`**, **`Arsipkan`**, dan *deep link* ke email asli. |

---

### Modul 2: Pemantauan Proyek Aktif (*Kolom Tengah Bawah & Tab `Projects`*)
Memberikan gambaran menyeluruh atas proyek jangka menengah sekaligus memisahkan komitmen kerja dan pribadi.

| Nama Fitur | Cara Kerja & Logika | Komponen Data / Input | Tampilan Visual / Output |
| :--- | :--- | :--- | :--- |
| **Pemisah Jalur Kerja & Pribadi** | Memisahkan proyek kantor dari proyek eksplorasi mandiri agar prioritas tidak bercampur. | Kategori proyek (`Kerja` / `Pribadi`). | Tab filter `Kerja | Pribadi | Semua` di atas kartu proyek. |
| **Penanda Status Kesehatan** | Memberikan sinyal visual cepat apakah proyek berjalan lancar, tertunda, atau terhambat. | Status (`Aman`, `Berisiko`, `Terhambat`) + catatan kendala 1 baris. | Lencana status berkode warna pada tiap kartu proyek + hitungan proyek berisiko di *Reminder Hub*. |
| **Pemicu Langkah Berikutnya (*Next Action*)** | Memastikan setiap proyek aktif memiliki minimal satu aksi konkret yang siap dieksekusi. | 1 tugas aktif terdekat yang terhubung ke Modul 1. | Satu baris *Next Action* di bawah tiap kartu proyek + tombol 1-klik angkat ke tugas hari ini. |
| **Kalkulator Progres Otomatis** | Menghitung persentase penyelesaian proyek secara objektif dari rasio tugas anak yang selesai. | Jumlah tugas selesai dibanding total tugas dalam proyek. | Indikator progres titik/bilah horizontal `#8fb28b` + persentase + hitung mundur tenggat. |
| **Filter Siklus Hidup Proyek** | Menyembunyikan proyek ide mentah atau yang sudah selesai agar layar tetap bersih. | Status siklus (`Ide`, `Aktif`, `Ditunda`, `Selesai`). | Di *Overview* hanya merender proyek berstatus `Aktif` dalam *grid* 2 kartu menyamping. |

---

### Modul 3: Pengembangan Diri & Pelacak Kebiasaan (*Kolom Kanan & Tab `Habits`*)
Berfokus pada pembangunan konsistensi jangka panjang secara fleksibel dan terukur.

| Nama Fitur | Cara Kerja & Logika | Komponen Data / Input | Tampilan Visual / Output |
| :--- | :--- | :--- | :--- |
| **Pelacak Frekuensi Mingguan** | Mengukur konsistensi berdasarkan target sesi per minggu (mis. 4x/minggu), bukan tuntutan *streak* kaku setiap hari. | Nama kebiasaan, target frekuensi mingguan, centang harian. | Di *Overview*: daftar ceklis cepat hari ini. Di tab `Habits`: matriks 7 hari (Senin–Minggu) + bilah target. |
| **Pencatat Metrik Kuantitatif** | Menyimpan angka capaian nyata di balik setiap kebiasaan. | Nilai numerik + satuan (km lari, menit belajar, halaman buku, liter air). | Label angka mini di samping ceklis + grafik tren bulanan di tab `Analytics`/`Habits`. |
| **Log Eksplorasi Keterampilan** | Mendokumentasikan progres belajar *skill* baru, materi teknis, atau buku. | Topik belajar, sumber materi, durasi sesi, 1 poin intisari. | Kartu progres kurikulum belajar dan arsip catatan di tab `Habits`. |
| **Skor Konsistensi 30 Hari** | Menjaga momentum kebiasaan baik tanpa memicu rasa bersalah saat terpaksa absen satu hari. | Riwayat log 30 hari terakhir dibanding target frekuensi. | Lencana persentase konsistensi (`86%`) di pojok kartu *Habit Hari Ini*. |
| **Pengelompokan Waktu Rutinitas** | Mengelompokkan kebiasaan mikro berdasarkan waktu pelaksanaan (`Pagi`, `Siang`, `Malam`). | Label blok waktu pelaksanaan. | Urutan daftar periksa yang menyesuaikan waktu berjalan. |

---

### Modul 4: Kalibrasi & Evaluasi Akhir Hari (*Kolom Kanan & Tab `Daily Review`*)
Ritual penutupan hari selama 3–5 menit untuk membersihkan pikiran dan menyiapkan esok pagi.

| Nama Fitur | Cara Kerja & Logika | Komponen Data / Input | Tampilan Visual / Output |
| :--- | :--- | :--- | :--- |
| **Skor Energi & Kualitas Fokus** | Mengukur kondisi fisik dan kejernihan mental harian untuk menemukan pola hari paling produktif. | 2 pemilih skala cepat (1–5) sebelum menutup hari. | Pemilih titik interaktif di kolom kanan + grafik korelasi di tab `Analytics`. |
| **Jurnal Satu Kemenangan Harian** | Melatih kesadaran terhadap progres nyata setiap hari meski ada tugas lain yang belum rampung. | 1 kolom teks singkat berisi pencapaian paling bermakna hari itu. | Input 1 baris di kolom kanan + lini masa arsip di tab `Daily Review`. |
| **Catatan Penyesuaian Besok** | Menangkap hambatan hari ini dan menetapkan 1 langkah perbaikan konkret untuk besok. | 1 kalimat evaluasi kendala dan rencana penyesuaian. | Muncul otomatis sebagai kartu **Catatan Hari Ini** (`#e1ddc8`) di puncak kolom kanan esok pagi. |
| **Asisten Pembersihan Tugas** | Memaksa keputusan jelas terhadap tugas hari ini yang belum selesai saat tombol `Selesaikan Hari` ditekan. | Aksi cepat per tugas tersisa (`Geser ke Besok`, `Kembalikan ke Proyek`, `Hapus`). | Modal dialog penutup hari agar daftar tugas kembali bersih sebelum istirahat. |
| **Agregasi Laporan Mingguan** | Menggabungkan catatan harian selama 7 hari terakhir menjadi bahan refleksi akhir pekan. | Rata-rata skor energi, % penyelesaian MIT, capaian kebiasaan. | Ringkasan evaluasi 1 halaman di tab `Analytics` / `Daily Review`. |

---

## 6. Strategi Teknis Integrasi Eksternal

### A. Integrasi Kalender (Microsoft Outlook/365 & Google Calendar)
* **Tahap 1 — Metode URL Privat (ICS / iCal) [Cepat & Ringan]:**
  * Menggunakan tautan `.ics` privat dari Google Calendar dan Outlook Web.
  * *Kelebihan:* Tanpa konfigurasi OAuth2/Azure/Google Cloud yang rumit.
  * *Batasan:* Bersifat *read-only* (tombol `+ Event` hanya tersimpan di database lokal dashboard).
* **Tahap 2 — Integrasi API Resmi (Microsoft Graph API + Google Calendar API) [Sinkronisasi Penuh]:**
  * Mendukung sinkronisasi **dua arah (*two-way sync*)** sekaligus membaca status undangan (*confirmed* vs. *tentative* untuk membedakan batang solid dan batang arsir di kolom kiri).

### B. Integrasi Rangkuman Email 48 Jam Terakhir
* **Penarikan Data:** Melalui *Microsoft Graph API* (Outlook/Exchange) dan/atau *Gmail API* (atau IMAP) dengan filter `receivedDateTime >= now - 48 hours`.
* **Pemrosesan AI:** Mengirimkan metadata dan potongan teks email yang sudah disaring ke model LLM (lokal maupun API) dengan *prompt* terstruktur untuk menghasilkan JSON berisi kategori (`Action Required`, `FYI`, `Schedule`) dan ringkasan 1–2 kalimat per email.
* **Penyimpanan Lokal (*Cache*):** Hasil ringkasan dan status *triage* (`belum ditinjau`, `dijadikan tugas`, `diarsipkan`) disimpan di tabel lokal agar tidak memproses ulang email yang sama berulang kali.

---

## 7. Skema Data Inti & Ritual Penggunaan

### Skema Tabel Database Minimalis (Cocok untuk SQLite / PostgreSQL / Supabase)
1. `projects`: `id`, `name`, `category` (Kerja/Pribadi), `lifecycle_status`, `health_status`, `deadline`, `progress_pct`.
2. `tasks`: `id`, `project_id`, `title`, `priority` (MIT/Reguler/Inbox), `due_date`, `est_minutes`, `actual_minutes`, `is_done`.
3. `habits` & `habit_logs`: Definisi (`id`, `name`, `target_per_week`, `routine_time`, `unit`) dan log harian (`habit_id`, `date`, `completed`, `metric_value`).
4. `daily_reviews`: `date`, `energy_score`, `focus_score`, `daily_win`, `adjustment_note`.
5. `email_digests`: `email_id`, `sender`, `subject`, `received_at`, `category`, `ai_summary`, `deep_link`, `triage_status`.
6. `calendar_events_cache`: `event_id`, `source` (Microsoft/Google/Lokal), `title`, `location`, `start_time`, `end_time`, `response_status` (confirmed/tentative), `last_synced`.

### Ritual 3 Waktu (< 10 Menit/Hari)
1. **Pagi (3–5 menit):** Baca *Catatan Hari Ini* di kanan atas, lirik jadwal di *Kolom Kiri*, tinjau *48h Email Digest* (ubah yang penting jadi tugas), lalu kunci **3 Tugas Utama (MIT)**.
2. **Sepanjang Hari (*On-the-fly*):** Aktifkan *Timer Fokus* dan *Focus Mode* di *Top Bar*, centang tugas selesai, dan lempar semua gangguan/ide mendadak ke *Quick Capture Bar*.
3. **Malam (3–5 menit):** Centang *Habit Hari Ini*, isi skor energi/fokus & 1 kemenangan harian, lalu klik **`Selesaikan Hari`** untuk merapikan sisa tugas dan menulis 1 penyesuaian untuk besok.