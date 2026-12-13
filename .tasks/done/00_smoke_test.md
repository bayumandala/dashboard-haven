---
task_id: T00
title: "Smoke test end-to-end pipeline orkestrasi"
depends_on: []
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/smoke_hello.py"
verification_command: "python -c \"from src.smoke_hello import greet; assert greet('Haven') == 'Hello, Haven!'; print('SMOKE_OK')\""
---

## 1. Tujuan Mikro
Membuat satu modul Python sederhana untuk menguji apakah alur delegasi dari `relay` ke `worker-coder` dan `worker-tester` berjalan normal serta mematuhi batasan `allowed_files`.

## 2. Konteks & Referensi (Read-Only)
- Tidak ada file referensi karena ini adalah uji coba awal pada repositori kosong.

## 3. Instruksi Implementasi Detail
1. Buat folder `src/` jika belum ada, lalu buat file `src/smoke_hello.py`.
2. Tambahkan fungsi `greet(name: str) -> str` yang mengembalikan string tepat berformat `f"Hello, {name}!"`.
3. Pastikan file memakai encoding UTF-8 dan tidak menyentuh atau membuat file lain di luar `src/smoke_hello.py`.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] File `src/smoke_hello.py` terbuat dan berisi fungsi `greet(name: str) -> str`.
- [ ] Tidak ada file yang dibuat atau diubah di luar `allowed_files`.
- [ ] `verification_command` berjalan dengan exit code `0` dan mencetak `SMOKE_OK`.