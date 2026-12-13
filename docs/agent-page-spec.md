# Spesifikasi Teknis: Halaman Tab "AI Agent" (`dashboard-haven`)

Dokumen ini mengunci keputusan arsitektur, skema database, kontrak IPC Rust, aturan layout responsif, penanganan edge case, dan rencana pemecahan micro-task (`.tasks/45_*.md` s.d. `53_*.md`) untuk tab **AI Agent**.

---

## 1. Skema Migrasi SQLite (`haven.db`)

File migrasi baru: `src/db/migrations/004_agent_dashboard.sql` (didaftarkan sebagai versi `4` di `src/db/migrations/index.ts`).

### 1.1 Tabel `agy_quota_snapshots`
Menyimpan snapshot historis kuota AGY Pro untuk grafik **Burn Rate AGY**.

```sql
CREATE TABLE IF NOT EXISTS agy_quota_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  model_group TEXT NOT NULL,            -- contoh: 'Gemini', 'Claude'
  window_label TEXT NOT NULL,           -- contoh: '5h', 'Weekly'
  remaining_pct INTEGER NOT NULL CHECK (remaining_pct BETWEEN 0 AND 100),
  reset_at TEXT,                        -- ISO-8601 UTC dari agy CLI (nullable)
  recorded_at TEXT NOT NULL             -- ISO-8601 UTC saat snapshot direkam
);

CREATE INDEX IF NOT EXISTS idx_agy_quota_lookup
  ON agy_quota_snapshots(model_group, window_label, recorded_at DESC);

CREATE INDEX IF NOT EXISTS idx_agy_quota_recorded
  ON agy_quota_snapshots(recorded_at);
```

- **Pemicu perekaman:** Setiap kali `get_agy_quota` sukses (baik dari `HomePage`, `AgentPage`, maupun auto-poll 5 menit saat tab aktif).
- **Deduplikasi:** Sebelum `INSERT`, cek baris terbaru untuk pasangan `(model_group, window_label)`. Lewati insert jika `remaining_pct` dan `reset_at` identik **dan** selisih waktu dari `recorded_at` terakhir `< 15 menit`.
- **Retensi:** Otomatis `DELETE FROM agy_quota_snapshots WHERE recorded_at < datetime('now', '-30 days')` setiap kali batch insert berjalan.

### 1.2 Tabel `agent_projects`
Menyimpan daftar folder repository Git lokal yang dipantau di tab AI Agent (terpisah dari tabel `projects` personal/kerja).

```sql
CREATE TABLE IF NOT EXISTS agent_projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
  path TEXT NOT NULL UNIQUE COLLATE NOCASE,
  linked_project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_agent_projects_sort
  ON agent_projects(sort_order, created_at);
```

- **Persistensi proyek aktif:** Disimpan pada tabel `app_settings` dengan key `active_agent_project_id`.
- **Penambahan folder:** Menggunakan picker folder native `@tauri-apps/plugin-dialog` (`open({ directory: true })`). Path dinormalisasi sebelum disimpan agar tidak duplikat.

---

## 2. Kontrak Rust IPC, Keamanan & Performa

Semua command baru didaftarkan di `src-tauri/src/lib.rs` dalam modul terpisah.

### 2.1 `opencode_stats.rs` — `get_opencode_daily_stats`
Membaca statistik penggunaan harian dari `opencode.db` lokal secara read-only via `sqlx`.

- **Input:** `days: u32` (`7 | 14 | 30`), `override_path: Option<String>` (opsional dari `app_settings` key `opencode_db_path`).
- **Auto-deteksi path default:**
  1. `override_path` (jika diset dan tidak kosong)
  2. `%USERPROFILE%\.local\share\opencode\opencode.db`
  3. Fallback `%LOCALAPPDATA%\opencode\opencode.db` dan `%APPDATA%\opencode\opencode.db`
- **Koneksi SQLite aman WAL:**
  - `SqliteConnectOptions::new().filename(&path).read_only(true).create_if_missing(false).busy_timeout(Duration::from_secs(3))`
- **Optimasi cache berbasis `mtime`:**
  - Simpan cache in-memory di Tauri managed state (`Mutex<OpenCodeStatsCache>`) yang mengunci kunci `(resolved_path, days)` beserta `(db_mtime, db_len, wal_mtime, wal_len)`.
  - Wajib memeriksa `opencode.db-wal` juga karena pada mode WAL, write baru memperbarui file `-wal` sebelum checkpoint. Jika signature tidak berubah, langsung kembalikan hasil cache tanpa membuka query SQLite.
- **Antisipasi Schema Drift (introspect `sqlite_master`):**
  1. **Utama (OpenCode v2, akurat per hari lokal):** Tabel `session_message` (`type = 'assistant'`), ekstrak `$.cost`, `$.tokens.input`, `$.tokens.output`, `$.tokens.reasoning`, `$.tokens.cache.read`, `$.tokens.cache.write`, dikelompokkan per `date(time_created / 1000, 'unixepoch', 'localtime')`.
  2. **Fallback 1:** Tabel `session_v2` (kolom langsung `cost`, `tokens_input`, `tokens_output`, `tokens_reasoning`, `tokens_cache_read`, `tokens_cache_write`).
  3. **Fallback 2 (legacy v1):** Tabel `message` dengan JSON `data`.
- **Output (`OpenCodeDailyStatsResponse`):**
  - `status: "ok" | "missing" | "schema_unsupported" | "error"`
  - `db_path: Option<String>`
  - `schema_source: Option<String>` (`"session_message" | "session_v2" | "message"`)
  - `days: Vec<OpenCodeDailyPoint>` (`date`, `total_tokens`, `input_tokens`, `output_tokens`, `reasoning_tokens`, `cache_read_tokens`, `cache_write_tokens`, `cost_usd`, `message_count`)
  - `error: Option<String>`

### 2.2 `git_projects.rs` — `get_git_repos_status` & `fetch_git_repo`
- **`get_git_repos_status(paths: Vec<String>) -> Vec<GitRepoStatus>`:**
  - Eksekusi paralel memakai `tokio` dengan batas concurrency **maksimal 4 repo serentak** (`Semaphore::new(4)`) dan `spawn_blocking`.
  - Murni lokal (tanpa akses jaringan):
    - `git --no-optional-locks status --porcelain=v2 --branch` (menghindari bentrok `.git/index.lock` saat OpenCode/IDE sedang bekerja)
    - `git for-each-ref --format=%(refname:short) refs/heads/`
    - `git log -n 5 --format=%H%x1f%h%x1f%s%x1f%an%x1f%cI`
  - **Windowless & non-interactive (Windows):** Semua `Command` wajib memasang `creation_flags(0x0800_0000)` (`CREATE_NO_WINDOW`) dan env `GIT_TERMINAL_PROMPT=0`. Timeout **5 detik** per command.
  - **Info fetch terakhir:** Baca `mtime` file `<repo>/.git/FETCH_HEAD` (jika ada) dan kembalikan sebagai `last_fetched_at: Option<String>` (ISO UTC) untuk tooltip kartu.
  - **Output per repo:** `path`, `is_git_repo`, `current_branch`, `local_branches`, `ahead`, `behind`, `staged_count`, `unstaged_count`, `untracked_count`, `is_dirty`, `recent_commits`, `last_fetched_at`, `error`.
- **`fetch_git_repo(path: String) -> GitFetchResult`:**
  - Dipicu manual on-demand lewat tombol **Fetch** per kartu.
  - Jalankan `git fetch --quiet` dengan `CREATE_NO_WINDOW`, `GIT_TERMINAL_PROMPT=0`, `GCM_INTERACTIVE=never` (mencegah popup Git Credential Manager di Windows), dan timeout **12 detik**.

### 2.3 `agent_telemetry.rs` — `get_agent_telemetry`
Mengadaptasi logika `tools/monitor_opencode.py` secara native di Rust.

- **Input:** `project_path: String`, `stale_sec: Option<u64>` (default `45`), `max_log_lines: Option<usize>` (default `500`).
- **Keamanan Path:**
  - Canonicalize `project_path` dan verifikasi berupa direktori valid.
  - Hanya membaca 5 file allowlist tetap di dalam `<canonical_project_path>/.tmp/`: `agent_states.json`, `live_status.json`, `task_runs.json`, `live_stream.log`, `last_run.log`. Tolak traversal / path arbitrary.
- **Ketahanan File Lock Windows:**
  - Baca file JSON/log dengan retry **3 kali** (jeda `25ms`) untuk menahan race condition saat `dispatch_opencode.py` menulis.
- **Stale Guard PID di Rust Windows (zero crate baru):**
  - Implementasi `is_pid_alive(pid: u32) -> bool` dengan FFI ringan (~15 baris) ke `kernel32.dll`: `OpenProcess(0x1000, 0, pid)` -> cek `GetLastError() == 5` (access denied = proses hidup) atau `GetExitCodeProcess == 259` (`STILL_ACTIVE`) -> `CloseHandle`.
  - Jika `meta.running == true` dan (`!pid_alive` atau `heartbeat_age > stale_sec`), tandai `is_stale = true` dan `stale_reason`, serta ubah display state agen aktif menjadi `INTERRUPTED`.
- **Tail Reader Log:**
  - Baca maksimal **256 KB** terakhir dari file log lalu ambil `max_log_lines` baris terakhir (default `500`), mencegah lonjakan memori/lag UI.
  - Sertakan `active_log_source: "live_stream" | "last_run" | "none"` (gunakan `live_stream.log` saat `is_running`, atau `last_run.log` saat selesai dengan fallback ke `live_stream.log` jika `last_run.log` belum ada).
- **Polling Adaptif (Frontend):**
  - Interval **2 detik** saat `is_running == true` dan tab AI Agent aktif, melambat ke **10 detik** saat idle/standby, dan otomatis pause saat tab/window tidak aktif (`refetchIntervalInBackground: false`).

---

## 3. Aturan Viewport, Layout & Edge Cases UI

### 3.1 Viewport & Grid 3 Baris
- **Bypass `DriftColumn` di `AppShell.tsx`:** Untuk `activeTab === "agent"`, render `<Active key={activeTab} />` langsung (sama seperti `home`) tanpa padding luar `DriftColumn` dan tanpa sub-header `<h1>` global (~36px) agar seluruh tinggi layar dialokasikan ke 3 baris utama.
- **Desktop (`>= 1024px` / `lg`):**
  - Wrapper luar: `lg:h-[calc(100dvh-60px)] lg:overflow-y-auto px-3 pb-3 pt-2` (di 1080p/900p = nol scroll vertikal; di 1366×768 dengan taskbar + DPI scaling 125–150% tetap menjadi safety net agar Baris 3 tidak terpotong).
  - Grid internal 3 baris: `grid gap-2.5 lg:h-full lg:min-h-[640px] lg:grid-rows-[minmax(160px,26fr)_minmax(256px,42fr)_minmax(190px,32fr)]`.
- **Tablet & Mobile (`< 1024px`):**
  - Kunci tinggi dilepas (`h-auto overflow-visible`), semua kolom bertumpuk vertikal dengan scroll halaman normal.

### 3.2 Komposisi Tiap Baris
1. **Baris 1 (`20% · 40% · 40%` pada `lg:grid-cols-[2fr_4fr_4fr]`):**
   - **20% Kuota AGY Pro:** Versi padat dari `get_agy_quota` (Gemini 5h/Weekly, Claude 5h/Weekly + progress bar + countdown reset + tombol refresh).
   - **40% Grafik Burn Rate AGY:** Pure SVG area/line chart (konsisten dengan `AnalyticsPage.tsx`, zero dependency baru, memakai token `DESIGN.md` + Radix Tooltip) dari `agy_quota_snapshots`.
   - **40% Grafik Harian OpenCode:** Pure SVG bar chart dengan kontrol `7H | 14H | 30H` dan toggle `Tokens | Cost` langsung di header kartu. Total token mencakup `input + output + reasoning + cache_read + cache_write` (rincian tampil pada tooltip hover).
2. **Baris 2 (`60% · 40%` pada `lg:grid-cols-[3fr_2fr]`):**
   - **60% Proyek Git (horizontal scroll):** Header kartu memuat tombol `+ Folder` dan `Refresh`. Strip kartu geser horizontal (`overflow-x-auto`). Tiap kartu menampilkan nama repo, branch aktif, dropdown/ringkasan branch lokal, status working tree (staged/unstaged/untracked), sinkronisasi remote (ahead/behind + tooltip `Fetch terakhir: ...` dari `.git/FETCH_HEAD`), tombol `Fetch` on-demand, dan ringkasan commit terakhir. Mengklik kartu menetapkan proyek aktif.
   - **40% Status Agent:** 4 baris-card padat 2-lini tanpa scroll untuk 4 agen utama (`Relay`, `Worker Coder`, `Worker Tester`, `AGY Neon`). Scroll internal aktif hanya jika `agent_states.json` memuat `> 4` agen. Tiap card memuat:
     - Lini 1: Nama agen + badge status + tugas aktif + aktivitas (1 baris truncate)
     - Lini 2: Tugas terakhir + badge status terakhir + last active (waktu relatif, durasi, retry)
     - Banner peringatan ringkas bila Stale Guard aktif.
3. **Baris 3 (`100%` — Switch 2 Mode Utama):**
   - Segmented switch: **`Log`** | **`Riwayat Task`**.
   - **Mode `Log`:**
     - Sub-toggle **`Tabel | Raw`**, toggle filter **`[RELAY_EVENT]`**, tombol **Copy**, toggle **Auto-scroll**, dan badge sumber file (`live_stream.log` saat running / `last_run.log` saat selesai).
     - Tampilan `Tabel`: kolom `#`, `Tag` (`[RELAY_EVENT]`, `[OUT]`, `[ERR]`, `[SYS]`), `Pesan`.
     - Tampilan `Raw`: monospace viewer dengan scroll internal.
   - **Mode `Riwayat Task`:**
     - Tabel terurut terbaru dari `.tmp/task_runs.json` (`Task`, `Status`, `Relay`, `Durasi`, `File Berubah`, `Waktu`).

### 3.3 Penanganan Edge Cases
- **Repo tanpa folder `.tmp/`:** Kartu Proyek Git tetap aktif penuh; panel Status Agent dan Baris 3 menampilkan empty state informatif non-error ("Belum ada telemetry OpenCode di proyek ini").
- **`opencode.db` hilang / kosong / schema tidak didukung:** Grafik OpenCode menampilkan empty state informatif beserta path yang dicari (tanpa crash atau toast error berulang).
- **Belum ada proyek Git terdaftar:** Strip Proyek Git menampilkan CTA `+ Tambah Folder Repo`; Status Agent & Baris 3 menampilkan panduan pilih proyek.

---

## 4. Urutan Pemecahan Micro-Task (`.tasks/45_*.md` – `53_*.md`)

Setiap micro-task dirancang atomic (1–3 file per task) agar stabil dieksekusi oleh `tools/dispatch_opencode.py` dengan verifikasi independen (`cargo check` / `npm run typecheck && npm test`).

| No | File Task | Ruang Lingkup (1–3 File) | Verifikasi |
|---|---|---|---|
| 45 | `.tasks/45_agent_db_migration.md` | `src/db/migrations/004_agent_dashboard.sql`, `src/db/migrations/index.ts`, `src/db/repos/agentRepo.ts` (+ test) | `npm run typecheck && npm test` |
| 46 | `.tasks/46_rust_opencode_stats.md` | `src-tauri/src/opencode_stats.rs`, `src-tauri/src/lib.rs` | `cargo check --manifest-path src-tauri/Cargo.toml` |
| 47 | `.tasks/47_rust_git_projects.md` | `src-tauri/src/git_projects.rs`, `src-tauri/src/lib.rs` | `cargo check --manifest-path src-tauri/Cargo.toml` |
| 48 | `.tasks/48_rust_agent_telemetry.md` | `src-tauri/src/agent_telemetry.rs`, `src-tauri/src/lib.rs` | `cargo check --manifest-path src-tauri/Cargo.toml` |
| 49 | `.tasks/49_agent_ipc_and_hooks.md` | `src/types/ipc.ts`, `src/lib/agentFormat.ts` (+ test), `src/features/agent/useAgentData.ts` | `npm run typecheck && npm test` |
| 50 | `.tasks/50_agent_row1_quota_charts.md` | `src/features/agent/AgyQuotaCompactCard.tsx`, `src/features/agent/AgyBurnRateChart.tsx`, `src/features/agent/OpenCodeDailyChart.tsx` | `npm run typecheck && npm test` |
| 51 | `.tasks/51_agent_row2_git_and_agents.md` | `src/features/agent/GitProjectsStrip.tsx`, `src/features/agent/AgentStatusPanel.tsx` | `npm run typecheck && npm test` |
| 52 | `.tasks/52_agent_row3_logs_and_history.md` | `src/features/agent/AgentLogPanel.tsx` | `npm run typecheck && npm test` |
| 53 | `.tasks/53_agent_page_assembly.md` | `src/features/agent/AgentPage.tsx`, `src/app/AppShell.tsx` | `npm run typecheck && npm test` |
