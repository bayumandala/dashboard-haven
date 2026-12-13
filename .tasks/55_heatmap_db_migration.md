---
task_id: T55_heatmap_db_migration
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - src/db/migrations/005_agent_activity_heatmap.sql
  - src/db/migrations/index.ts
verification_command: npm run typecheck && npm test
---

# Task: Migrasi SQLite `005_agent_activity_heatmap`

## 1. Tujuan
Menambahkan skema SQLite versi 5 di `haven.db` untuk menyimpan cache agregasi aktivitas harian terpadu (`agent_activity_daily`) dan state pemindaian inkremental file `transcript.jsonl` milik AGY (`agy_transcript_scan_state`).

## 2. Referensi Konteks (Read-Only)
File berikut BOLEH dibaca oleh `worker-coder` dan `worker-tester` untuk mencocokkan signature, tipe data, dan pola kode eksisting, tetapi **DILARANG diedit**:
- `src/db/migrations/004_agent_dashboard.sql` — konvensi DDL SQLite dan penamaan indeks.
- `src/db/migrations/index.ts` — struktur array `MIGRATIONS` dan pola import `?raw`.

## 3. Spesifikasi Teknis (Per File di `allowed_files`)

### `src/db/migrations/005_agent_activity_heatmap.sql`
Buat file migrasi baru berisi 2 tabel dan 1 indeks:
```sql
CREATE TABLE IF NOT EXISTS agent_activity_daily (
  date TEXT PRIMARY KEY,
  opencode_messages INTEGER NOT NULL DEFAULT 0 CHECK (opencode_messages >= 0),
  opencode_tokens INTEGER NOT NULL DEFAULT 0 CHECK (opencode_tokens >= 0),
  opencode_cost REAL NOT NULL DEFAULT 0 CHECK (opencode_cost >= 0),
  haven_tasks INTEGER NOT NULL DEFAULT 0 CHECK (haven_tasks >= 0),
  agy_steps INTEGER NOT NULL DEFAULT 0 CHECK (agy_steps >= 0),
  agy_fallback_used INTEGER NOT NULL DEFAULT 0 CHECK (agy_fallback_used IN (0, 1)),
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agy_transcript_scan_state (
  conversation_id TEXT PRIMARY KEY,
  mtime_ms INTEGER NOT NULL,
  file_size INTEGER NOT NULL,
  daily_counts_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_agent_activity_daily_updated
  ON agent_activity_daily(updated_at);
```

### `src/db/migrations/index.ts`
- Import `agentActivityHeatmap005` dari `"./005_agent_activity_heatmap.sql?raw"`.
- Tambahkan `{ version: 5, name: "agent_activity_heatmap", sql: agentActivityHeatmap005 }` di akhir array `MIGRATIONS`.

## 4. Batasan Ruang Lingkup (Out of Scope)
- Dilarang membuat, mengubah, atau menghapus file di luar `allowed_files`.
- Dilarang mengubah migrasi `001`–`004`.
- Jangan menulis kode Rust, IPC, atau UI React di task ini.

## 5. Acceptance Criteria (Checklist Audit `worker-tester`)
- [ ] **AC-1:** `src/db/migrations/005_agent_activity_heatmap.sql` mendefinisikan tabel `agent_activity_daily`, `agy_transcript_scan_state`, dan indeks `idx_agent_activity_daily_updated` persis sesuai spesifikasi.
- [ ] **AC-2:** `src/db/migrations/index.ts` mendaftarkan migrasi versi `5` (`agent_activity_heatmap`) secara berurutan setelah versi `4`.
- [ ] **AC-3:** Tidak ada perubahan pada file migrasi lama `001`–`004`.
- [ ] **AC-4:** Perintah `npm run typecheck && npm test` lulus dengan exit code `0`.
