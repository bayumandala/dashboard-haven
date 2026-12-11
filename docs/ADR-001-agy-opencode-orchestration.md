# ADR-001: Arsitektur Orkestrasi AGY (Gemini 4 Neon) ke OpenCode

- **Status:** Final (Disetujui untuk Implementasi)
- **Tanggal:** 2026-12-11
- **Environment:** Windows (PowerShell), Google Antigravity (AGY), OpenCode v2.5.1 (`opencode-cli.exe`)

---

## 1. Konteks & Batasan
- **Batasan akses model:** Gemini 4 Neon hanya tersedia di dalam runtime AGY dan tidak diekspos sebagai API eksternal, sehingga OpenCode tidak bisa memanggil Neon secara langsung.
- **Keputusan arah orkestrasi:** Alur ditetapkan satu arah dari **Neon (AGY) → OpenCode**, dengan OpenCode tetap menjalankan model worker yang terkonfigurasi di dalamnya.
- **Kebutuhan operasional:** Pekerjaan sudah dipecah menjadi langkah kecil/mikro berbasis file `.md`, sehingga dibutuhkan jalur delegasi yang bersih, tahan error *escaping* Windows, hemat context window di AGY, dan mudah diaudit.

---

## 2. Sistem & Arsitektur 3 Lapis

| Lapisan | Komponen | Peran Utama | Akses & Batasan |
| :--- | :--- | :--- | :--- |
| **Lapis 1: Architect & Reviewer** | **Gemini 4 Neon (AGY)** | Perencanaan, pemecahan micro-task `.md`, audit `git diff`, verifikasi test, keputusan merge/rework | Tidak menulis kode rutin jika sudah didelegasikan; memegang keputusan arsitektur & gatekeeping akhir |
| **Lapis 2: Dummy Orchestrator** | **`relay` (OpenCode Primary Agent)** | Satu-satunya titik kontak dengan AGY; membaca routing dari `.md` dan mengatur eksekusi subagent (Model: `opencode/deepseek-v4.1-flash-free`) | Disimpan global di `$HOME\.config\opencode\agents\relay.md`; **read-only** ke `.tasks/**` dan hanya boleh memanggil `worker-*`; dilarang edit kode atau jalankan shell |
| **Lapis 3: Worker Agents** | **`worker-*` (OpenCode Subagents)** | Eksekusi teknis spesialis (mis. `worker-coder`, `worker-tester`) memakai model coding OpenCode | Boleh edit file sesuai `allowed_files` pada `.md` dan menjalankan perintah verifikasi |

---

## 3. Metode Jembatan (Bridge)

### Metode Utama (Aktif): Local Dispatcher Script + AGY Rules (Opsi 2)
Neon tidak memanggil perintah CLI OpenCode mentah secara langsung, melainkan memanggil satu skrip Python perantara (`tools/dispatch_opencode.py`) sesuai SOP/Rules di AGY.

- **Binary CLI Windows:** Menggunakan `opencode-cli.exe` bawaan OpenCode Desktop yang sudah didaftarkan ke `PATH` Windows, bukan `opencode.exe` GUI.
- **Alasan pemilihan metode:**
  1. Menghilangkan error *escaping* karakter kutip/multiline di PowerShell karena instruksi dibaca dari file `.md`.
  2. Menyediakan guardrail *timeout* proses dan pencatatan log penuh ke file lokal (`.tmp/last_run.log`).
  3. Menjaga context window Neon tetap bersih dengan hanya mengembalikan ringkasan terstruktur ke stdout AGY.

### Jalur Upgrade Opsional (Fase Lanjutan): Persistent Server (Opsi 3)
Jika *cold start* CLI per tugas mulai terasa lambat, backend skrip `dispatch_opencode.py` cukup diubah agar mengirim tugas ke `opencode-cli serve` lokal tanpa mengubah struktur `.tasks/*.md`, agent `relay`, maupun SOP di AGY.

---

## 4. Alur Kerja Eksekusi (End-to-End)
1. **Penyusunan Micro-Task (AGY / Neon):** Neon membuat file tugas mikro terpisah (mis. `.tasks/01_schema.md`).
2. **Pemicuan Dispatcher (AGY / Neon):** Neon menjalankan perintah standar ke dispatcher:
   ```powershell
   python tools/dispatch_opencode.py --task-file .tasks/01_schema.md --timeout 300
   ```
3. **Pemanggilan Titik Kontak Tunggal (Dispatcher → OpenCode):** Skrip memanggil `opencode-cli run` dengan target khusus `--agent relay` dan model `opencode/deepseek-v4.1-flash-free`.
4. **Routing Tanpa Distorsi (`relay` → `worker-*`):** `relay` membaca metadata routing dari file `.md`, lalu memanggil subagent secara berurutan (mis. `worker-coder` → `worker-tester`) dengan meneruskan **path file `.md` asli** (aturan *anti-telephone game*).
5. **Eksekusi & Retry Internal (`worker-*`):** Worker mengedit kode sesuai batasan dan menjalankan perintah tes. Jika gagal, `relay` melakukan retry internal maksimal sesuai `max_retries` (default `2`).
6. **Pelaporan Ringkas (`relay` → Dispatcher → AGY):** `relay` mengembalikan status terstruktur (YAML ringkas: status, subagent yang berjalan, daftar file berubah, ringkasan verifikasi, blocker/error).
7. **Verifikasi Deterministik (AGY / Neon):** Neon memverifikasi hasil nyata lewat `git diff` dan test runner lokal sebelum lanjut ke file micro-task berikutnya.

---

## 5. Kontrak Standar & Guardrail Wajib
1. **Struktur Minimal File Micro-Task (`.tasks/xx_*.md`):**
   - `task_id` & dependensi urutan.
   - `worker_sequence` (daftar subagent berurutan).
   - `max_retries` (default `2`).
   - `allowed_files` (whitelist file yang boleh diubah).
   - Instruksi mikro konkret.
   - `verification_command` (perintah test/lint objektif).
2. **Anti-Telephone Game:** `relay` dilarang merangkum atau menulis ulang spesifikasi teknis dari Neon; worker wajib membaca langsung file `.md` sumber.
3. **Verifikasi Berbasis Bukti:** Neon dilarang menandai task selesai hanya berdasarkan klaim teks dari worker; status lulus wajib dibuktikan oleh `git diff` dan exit code test.
4. **Eskalasi Keras:** Jika worker gagal menembus batas `max_retries` atau spec ambigu/file tidak ditemukan, `relay` wajib berhenti (`FAIL` / `BLOCKED`) dan mengembalikan kendali ke Neon.

---

## 6. Roadmap Implementasi Bertahap
- [x] **Tahap 1 — Setup CLI Windows:** `opencode-cli.exe` v2.5.1 terdaftar di `PATH` dan model `opencode/deepseek-v4.1-flash-free` dipilih untuk `relay`.
- [ ] **Tahap 2 — Setup Dummy Orchestrator:** Simpan `$HOME\.config\opencode\agents\relay.md` dan lakukan tes isolasi (memastikan `relay` tidak bisa edit/shell).
- [ ] **Tahap 3 — Setup Worker Subagents:** Buat definisi subagent spesialis (`worker-coder`, `worker-tester`) beserta batasan izin dan model masing-masing.
- [ ] **Tahap 4 — Standarisasi Template `.md`:** Kunci template file micro-task `.tasks/xx_*.md` agar konsisten dibaca Neon, `relay`, dan worker.
- [ ] **Tahap 5 — Bridge & SOP AGY:** Buat `tools/dispatch_opencode.py` dan pasang Rules/SOP orkestrasi di AGY.
- [ ] **Tahap 6 — Uji Coba End-to-End:** Jalankan 1 micro-task nyata dari Neon → Dispatcher → `relay` → Worker → Verifikasi Neon.