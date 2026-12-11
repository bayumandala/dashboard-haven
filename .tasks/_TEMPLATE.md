---
task_id: T01
title: "<judul_singkat_tugas>"
depends_on: []
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "<path/file_yang_boleh_diubah_1>"
  - "<path/file_yang_boleh_dibuat_2>"
verification_command: "<perintah_test_atau_lint_atau_none>"
---

## 1. Tujuan Mikro
<Jelaskan 1 tujuan spesifik yang ingin dicapai pada langkah ini. Maksimal 2-3 kalimat.>

## 2. Konteks & Referensi (Read-Only)
- `<path/file_referensi_jika_ada>` — <alasan kenapa perlu dibaca>

## 3. Instruksi Implementasi Detail
1. <Langkah teknis konkret 1>
2. <Langkah teknis konkret 2>
3. <Batasan/edge-case yang wajib ditangani>

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] <Kondisi objektif 1 yang bisa dicek>
- [ ] <Kondisi objektif 2 yang bisa dicek>
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `verification_command` berjalan dengan exit code `0`.