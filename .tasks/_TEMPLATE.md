---
task_id: T01_nama_singkat_task
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - path/ke/file_utama.py
  - tests/test_file_utama.py
verification_command: pytest tests/test_file_utama.py -q
---

# Task: <Judul Singkat dan Spesifik>

## 1. Tujuan
<Jelaskan dalam 1-2 kalimat apa yang diubah dan kenapa perubahan ini diperlukan. Hindari narasi latar belakang panjang yang tidak berdampak ke kode.>

## 2. Referensi Konteks (Read-Only)
File berikut BOLEH dibaca oleh `worker-coder` dan `worker-tester` untuk mencocokkan signature, tipe data, dan pola kode eksisting, tetapi **DILARANG diedit**:
- `<path/ke/file_referensi_1>` — <bagian spesifik yang perlu dilihat, mis. skema tabel / tipe data / helper>
- `<path/ke/file_referensi_2>` — <opsional, hapus baris ini jika tidak ada>

## 3. Spesifikasi Teknis (Per File di `allowed_files`)

### `<path/ke/file_utama.py>`
- <Perubahan spesifik: nama fungsi/class, parameter, tipe kembalian, dan logika yang diharapkan>
- <Penanganan kondisi kosong/error secara eksplisit: jika kondisi X terjadi maka kembalikan/raise Y>
- <Nilai default atau konstanta baku yang harus dipakai agar coder tidak menebak>

### `<tests/test_file_utama.py>`
- <Skenario normal yang wajib diuji>
- <Skenario edge case / error handling yang wajib diuji>

## 4. Batasan Ruang Lingkup (Out of Scope)
- Dilarang membuat, mengubah, atau menghapus file di luar `allowed_files`.
- Dilarang melakukan refactor atau memformat ulang baris kode yang tidak terkait Bagian 3.
- <Tambahkan larangan spesifik lain jika perlu, mis. "Jangan ubah signature fungsi publik lama">

## 5. Acceptance Criteria (Checklist Audit `worker-tester`)
Setiap item di bawah ini wajib diverifikasi satu per satu oleh `worker-tester` ke dalam field `criteria_check`:
- [ ] **AC-1:** <Kriteria fungsional objektif pertama yang dapat dibuktikan dari kode/tes>
- [ ] **AC-2:** <Kriteria fungsional objektif kedua>
- [ ] **AC-3:** <Kriteria penanganan edge case / error handling>
- [ ] **AC-4:** Perintah `verification_command` lulus dengan exit code `0` tanpa pelemahan assertion atau skip tes.