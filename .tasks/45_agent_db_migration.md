---
task_id: T45_agent_db_migration
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - src/db/migrations/004_agent_dashboard.sql
  - src/db/migrations/index.ts
  - src/db/repos/agentRepo.ts
  - src/db/repos/agentRepo.test.ts
verification_command: npm run typecheck && npm test
---

# Task: Migrasi SQLite `004_agent_dashboard` & Repository `agentRepo.ts`

## 1. Tujuan
Menambahkan skema SQLite baru di `haven.db` untuk menyimpan snapshot historis kuota AGY (`agy_quota_snapshots`) dan daftar folder repository Git lokal (`agent_projects`), beserta fungsi CRUD, deduplikasi `<15 menit`, dan retensi otomatis 30 hari di `src/db/repos/agentRepo.ts`.

## 2. Referensi Konteks (Read-Only)
File berikut BOLEH dibaca oleh `worker-coder` dan `worker-tester` untuk mencocokkan signature, tipe data, dan pola kode eksisting, tetapi **DILARANG diedit**:
- `src/db/migrations/001_init.sql` — konvensi DDL SQLite, naming index, dan FK ke `projects(id)`.
- `src/db/migrations/003_event_body.sql` — contoh migrasi inkremental.
- `src/db/migrations/index.ts` — struktur array `MIGRATIONS`.
- `src/db/repos/settingsRepo.ts` — pola `getDb()`, `db.select`, `db.execute`, dan `nowIso()`.
- `src/db/id.ts` — helper pembuatan ID (`newId()`).
- `src/lib/dates.ts` — helper `nowIso()`.

## 3. Spesifikasi Teknis (Per File di `allowed_files`)

### `src/db/migrations/004_agent_dashboard.sql`
Buat file migrasi baru berisi 2 tabel dan 3 indeks:
```sql
CREATE TABLE IF NOT EXISTS agy_quota_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  model_group TEXT NOT NULL,
  window_label TEXT NOT NULL,
  remaining_pct INTEGER NOT NULL CHECK (remaining_pct BETWEEN 0 AND 100),
  reset_at TEXT,
  recorded_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_agy_quota_lookup
  ON agy_quota_snapshots(model_group, window_label, recorded_at DESC);

CREATE INDEX IF NOT EXISTS idx_agy_quota_recorded
  ON agy_quota_snapshots(recorded_at);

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

### `src/db/migrations/index.ts`
- Import `agentDashboard004` dari `"./004_agent_dashboard.sql?raw"`.
- Tambahkan `{ version: 4, name: "agent_dashboard", sql: agentDashboard004 }` di akhir array `MIGRATIONS`.

### `src/db/repos/agentRepo.ts`
Ekspor tipe dan fungsi berikut:
- Tipe:
  - `AgyQuotaSnapshotInput`: `{ modelGroup: string; windowLabel: string; remainingPct: number; resetAt: string | null }`
  - `AgyQuotaSnapshot`: `{ id: number; modelGroup: string; windowLabel: string; remainingPct: number; resetAt: string | null; recordedAt: string }`
  - `AgentProject`: `{ id: string; name: string; path: string; linkedProjectId: string | null; sortOrder: number; createdAt: string; updatedAt: string }`
- Helper murni (diekspor untuk unit test):
  - `normalizeRepoPath(rawPath: string): string` — trim whitespace, ubah `/` menjadi `\`, hapus trailing backslash kecuali root drive (`C:\`).
  - `shouldSkipQuotaSnapshot(latest: { remainingPct: number; resetAt: string | null; recordedAt: string } | null, next: AgyQuotaSnapshotInput, nowMs: number, dedupWindowMs = 15 * 60_000): boolean` — kembalikan `true` hanya jika `latest` ada, `latest.remainingPct === Math.round(next.remainingPct)`, `(latest.resetAt ?? null) === (next.resetAt ?? null)`, dan `nowMs - Date.parse(latest.recordedAt) < dedupWindowMs` (dengan pengaman jika `Date.parse` NaN maka `false`).
- Operasi DB `agy_quota_snapshots`:
  - `recordAgyQuotaSnapshots(items: AgyQuotaSnapshotInput[], nowMs = Date.now()): Promise<number>` — untuk setiap item valid (`modelGroup.trim()`, `windowLabel.trim()`, `remainingPct` clamped `0..100` integer), cek snapshot terbaru `(model_group, window_label)`. Jika `shouldSkipQuotaSnapshot` false, `INSERT` baris baru dengan `recorded_at = new Date(nowMs).toISOString()`. Setelah loop selesai (jika `items.length > 0`), jalankan retensi otomatis 30 hari: `DELETE FROM agy_quota_snapshots WHERE recorded_at < $1` dengan cutoff ISO `new Date(nowMs - 30 * 86_400_000).toISOString()`. Kembalikan jumlah baris yang di-insert.
  - `listAgyQuotaSnapshots(hoursBack = 168): Promise<AgyQuotaSnapshot[]>` — ambil snapshot sejak `Date.now() - hoursBack * 3_600_000` terurut `recorded_at ASC`.
- Operasi DB `agent_projects`:
  - `listAgentProjects(): Promise<AgentProject[]>` — urut `sort_order ASC, created_at ASC`.
  - `addAgentProject(input: { path: string; name?: string; linkedProjectId?: string | null }): Promise<AgentProject>` — normalisasi path via `normalizeRepoPath`. Jika `name` kosong, ambil segmen nama folder terakhir dari path. Jika path sudah terdaftar (case-insensitive), kembalikan baris eksisting tanpa error duplikat. Jika baru, buat ID via `newId()`, `sort_order = (max + 1)` atau `0`, simpan dan kembalikan `AgentProject`.
  - `removeAgentProject(id: string): Promise<void>` — hapus baris dari `agent_projects` berdasarkan `id`.
  - `getActiveAgentProjectId(): Promise<string | null>` dan `setActiveAgentProjectId(id: string | null): Promise<void>` — simpan/baca key `"active_agent_project_id"` via `getSetting`/`setSetting` dari `./settingsRepo` (gunakan string kosong `""` saat `null` dan kembalikan `null` jika kosong).

### `src/db/repos/agentRepo.test.ts`
Tulis unit test Vitest untuk helper murni `normalizeRepoPath` dan `shouldSkipQuotaSnapshot`:
- `normalizeRepoPath`: trim spasi, konversi slash, hapus trailing slash, pertahankan root drive `C:\`.
- `shouldSkipQuotaSnapshot`:
  - `latest === null` -> `false`.
  - nilai & `resetAt` identik dan selisih 10 menit -> `true`.
  - nilai & `resetAt` identik tetapi selisih >= 15 menit -> `false`.
  - `remainingPct` berubah meski selisih 1 menit -> `false`.
  - `resetAt` berubah meski `remainingPct` sama -> `false`.

## 4. Batasan Ruang Lingkup (Out of Scope)
- Dilarang membuat, mengubah, atau menghapus file di luar `allowed_files`.
- Dilarang mengubah migrasi `001`–`003` atau tabel `projects` eksisting.
- Jangan menulis kode UI React atau IPC Rust di task ini.

## 5. Acceptance Criteria (Checklist Audit `worker-tester`)
- [ ] **AC-1:** `004_agent_dashboard.sql` mendefinisikan `agy_quota_snapshots` dan `agent_projects` (termasuk `linked_project_id REFERENCES projects(id) ON DELETE SET NULL` dan `UNIQUE COLLATE NOCASE` pada `path`) serta terdaftar sebagai versi `4` di `src/db/migrations/index.ts`.
- [ ] **AC-2:** `agentRepo.ts` mengimplementasikan dedup `<15 menit` (`shouldSkipQuotaSnapshot`), prune otomatis 30 hari pada `recordAgyQuotaSnapshots`, CRUD `agent_projects` (idempoten terhadap path duplikat), dan persistensi `active_agent_project_id` di `app_settings`.
- [ ] **AC-3:** `agentRepo.test.ts` menguji seluruh skenario normal dan edge case untuk `normalizeRepoPath` dan `shouldSkipQuotaSnapshot`.
- [ ] **AC-4:** `npm run typecheck && npm test` lulus dengan exit code `0`.
