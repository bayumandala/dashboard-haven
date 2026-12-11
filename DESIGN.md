# Haven Design Direction

Dokumen arah visual ringkas untuk dashboard produktivitas pribadi **Haven** (*Warm Organic Minimalism*), melengkapi spesifikasi fungsional di `blueprint_dashboard_produktivitas.md`.

## Liveliness Dials

Dial: ENERGY 1 / RHYTHM 2 / MOTION 1

- **ENERGY 1 (Calm):** Antarmuka kerja harian yang tenang agar pengguna dapat fokus berjam-jam tanpa kelelahan visual.
- **RHYTHM 2 (Consistent with intentional breaks):** Proporsi kolom asimetris 20% / 60% / 20% di desktop dengan zona eksekusi tengah sebagai titik fokus utama, serta reflow adaptif 2 kolom (tablet) dan 1 kolom (mobile).
- **MOTION 1 (Hover & functional state transitions only):** Hanya transisi warna/hover singkat dan animasi grid Focus Mode; tidak ada animasi loop terus-menerus.

## Keputusan Visual (Alasan 1-Baris: R-31)

- **Palet Warna (R-01, R-29):** Basis krem hangat (`#f7f2e8`) dan pasir (`#e1ddc8`) menggantikan putih murni untuk mengurangi silau layar, dengan aksen tunggal sage (`#8fb28b` / `#4e6f4c` untuk indikator non-teks >= 3:1) dan teks charcoal hutan (`#2C362E`).
- **Mode Terang Permanen (R-21):** Aplikasi secara sengaja hanya menggunakan `color-scheme: light` karena palet krem-pasir dirancang khusus sebagai permukaan kertas hangat untuk sesi kerja siang hari tanpa silau; toggle dark mode tidak masuk cakupan M1.
- **Tipografi (R-06):** `Plus Jakarta Sans` dipakai untuk judul dan angka KPI agar terasa hangat dan ramah, dipasangkan dengan `Inter` pada daftar tugas dan metadata padat karena keterbacaan `tabular-nums` dan bentuk karakter yang jelas pada ukuran 12px sampai 14px. Judul kartu memakai sentence/title case tanpa uppercase berjarak lebar.
- **Ikon (R-04):** `lucide-react` dipilih karena ketebalan garis 1.75px sampai 2px yang seragam menyatu dengan tepi membulat `12px` hingga `14px` tanpa mendominasi teks daftar tugas.
- **Elevasi & Bayangan (R-12):** Kartu utama (`Card`) duduk datar dengan garis tepi `border-sand` tanpa bayangan agar kanvas tenang; bayangan (`--shadow-overlay`) hanya diberikan pada lapisan mengambang (`Dialog` dan `Popover`) untuk menandai elevasi nyata.
- **Bentuk & Radius (R-11):** Radius dibedakan berdasarkan peran: `14px` untuk kontainer kartu/overlay, `12px` untuk kontrol input/tombol, `10px` untuk sel tanggal kalender, dan `full` khusus untuk badge status serta checkbox bulat.
- **Gerakan (R-19):** Transisi dibatasi pada perubahan status hover/active dan lipatan panel Focus Mode, dan seluruhnya dinonaktifkan di bawah `prefers-reduced-motion: reduce`.
