---
task_id: T49_agent_ipc_and_hooks
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - src/types/ipc.ts
  - src/features/quota/quotaParser.ts
  - src/lib/agentFormat.ts
  - src/lib/agentFormat.test.ts
  - src/features/agent/useAgentData.ts
verification_command: npm run typecheck && npm test
---

# Task: Tipe IPC Agent, Helper Format & React Query Hooks (`useAgentData.ts`)

## 1. Tujuan
Menyediakan kontrak tipe TypeScript untuk 3 modul IPC Rust baru, memperkaya `QuotaItem` agar bisa direkam ke `agy_quota_snapshots`, membuat helper murni formatting/parsing log/task/agent dengan unit test, serta hooks React Query (`useAgentData.ts`) termasuk polling adaptif dan pencatatan snapshot kuota AGY.

## 2. Referensi Konteks (Read-Only)
File berikut BOLEH dibaca oleh `worker-coder` dan `worker-tester` untuk mencocokkan signature, tipe data, dan pola kode eksisting, tetapi **DILARANG diedit**:
- `src-tauri/src/opencode_stats.rs` — nama field camelCase `OpenCodeDailyStatsResponse` dan `OpenCodeDailyPoint`.
- `src-tauri/src/git_projects.rs` — nama field camelCase `GitRepoStatus`, `GitCommitInfo`, `GitFetchResult`.
- `src-tauri/src/agent_telemetry.rs` — nama field camelCase `AgentTelemetryResponse`.
- `src/db/repos/agentRepo.ts` — fungsi `recordAgyQuotaSnapshots`, `listAgyQuotaSnapshots`, `listAgentProjects`, `addAgentProject`, `removeAgentProject`, `getActiveAgentProjectId`, `setActiveAgentProjectId`.
- `src/features/quota/QuotaCard.tsx` — queryKey `["agy-quota"]` dan pola `invoke("get_agy_quota")`.
- `src/features/quota/quotaParser.test.ts` — pastikan perubahan `QuotaItem` tetap 100% kompatibel dengan test lama.

## 3. Spesifikasi Teknis (Per File di `allowed_files`)

### `src/types/ipc.ts`
Tambahkan tipe (jangan ubah tipe eksisting):
- `OpenCodeDailyPoint`: `{ date: string; totalTokens: number; inputTokens: number; outputTokens: number; reasoningTokens: number; cacheReadTokens: number; cacheWriteTokens: number; costUsd: number; messageCount: number }`
- `OpenCodeDailyStatsResponse`: `{ status: "ok" | "missing" | "schema_unsupported" | "error"; dbPath: string | null; schemaSource: string | null; days: OpenCodeDailyPoint[]; error: string | null }`
- `GitCommitInfo`: `{ hash: string; shortHash: string; subject: string; author: string; committedAt: string }`
- `GitRepoStatus`: `{ path: string; isGitRepo: boolean; currentBranch: string; localBranches: string[]; ahead: number; behind: number; stagedCount: number; unstagedCount: number; untrackedCount: number; isDirty: boolean; recentCommits: GitCommitInfo[]; lastFetchedMs: number | null; error: string | null }`
- `GitFetchResult`: `{ path: string; ok: boolean; lastFetchedMs: number | null; error: string | null }`
- `AgentTelemetryResponse`: `{ hasTmpDir: boolean; hasTelemetry: boolean; isRunning: boolean; isStale: boolean; staleReason: string | null; agentStates: Record<string, unknown> | null; liveStatus: Record<string, unknown> | null; taskRuns: Record<string, unknown> | null; activeLogSource: "live_stream" | "last_run" | "none"; logLines: string[] }`

### `src/features/quota/quotaParser.ts`
- Tambahkan field opsional pada `QuotaItem` (backward compatible):
  - `modelGroup?: string` (hasil shortModel: `"Gemini"`, `"Claude"`, atau nama grup asli)
  - `windowLabel?: string` (`"Weekly"` jika `weekly`, atau `win` asli seperti `"5h"`, atau `"Default"` jika kosong)
  - `resetAt?: string | null` (nilai mentah `b.reset_time ?? b.resetTime ?? null`)
- Isi ketiga field tersebut di `parseAgyQuota` tanpa mengubah `id`, `label`, `percent`, atau `resetText`.

### `src/lib/agentFormat.ts`
Ekspor helper murni berikut:
- `formatCompactTokens(n: number): string` — contoh: `0` -> `"0"`, `950` -> `"950"`, `12500` -> `"12.5K"`, `1_250_000` -> `"1.25M"`, `1_500_000_000` -> `"1.5B"`.
- `formatUsd(cost: number): string` — `$0.00` jika `0`, `$0.0042` jika `< 0.01`, `$1.25` jika `>= 0.01`.
- `formatDurationSec(sec: number | null | undefined): string` — `"—"` jika null/undefined/NaN; `< 60` -> `"12.3 dtk"`; `>= 60` -> `"2m 15d"`.
- `formatRelativeTime(isoOrMs: string | number | null | undefined, nowMs = Date.now()): string` — `"—"` jika kosong/invalid; `< 5s` `"baru saja"`, `< 60s` `"{n} dtk lalu"`, `< 3600s` `"{n} mnt lalu"`, `< 86400s` `"{n} jam lalu"`, else `"{n} hr lalu"`.
- `ParsedLogRow`: `{ index: number; tag: "RELAY_EVENT" | "OUT" | "ERR" | "SYS"; message: string; raw: string; isRelayEvent: boolean }`
- `parseLogLines(lines: string[], onlyRelayEvents = false): ParsedLogRow[]` — deteksi prefix `[OUT]`, `[ERR]`, `[RELAY_EVENT]` (atau substring `[RELAY_EVENT]` di dalam baris `[OUT] [RELAY_EVENT] ...`), bersihkan prefix untuk `message`, pertahankan nomor baris 1-based `index`, filter jika `onlyRelayEvents`.
- `AgentCardViewModel`: `{ key: string; title: string; role: string; displayState: string; activeTaskId: string | null; activity: string; currentRetry: number; elapsedSec: number | null; lastTaskId: string | null; lastVerdict: string | null; lastFinishedAt: string | null; lastDurationSec: number | null; lastRetryCount: number | null }`
- `extractAgentCards(telemetry: AgentTelemetryResponse | null | undefined): AgentCardViewModel[]` — selalu kembalikan minimal 4 agen default (`relay`, `worker-coder`, `worker-tester`, `agy-neon`) dalam urutan baku + agen tambahan jika ada di `agentStates.agents`. Terapkan override Stale Guard: jika `telemetry.isStale` dan state termasuk `WORKING | RETRYING | WAITING_SUBAGENT | WAITING_OPENCODE`, ubah `displayState` menjadi `"INTERRUPTED"` dan `activity` menjadi `"Terhenti mendadak saat mengerjakan <task>."`.
- `TaskRunRow`: `{ taskFile: string; taskName: string; status: string; relayStatus: string; durationSec: number | null; gitDeltaCount: number; finishedAt: string | null; startedAt: string | null }`
- `extractTaskRuns(taskRuns: Record<string, unknown> | null | undefined): TaskRunRow[]` — ubah objek `.tmp/task_runs.json` menjadi array terurut terbaru (`finishedAt ?? startedAt` descending).

### `src/lib/agentFormat.test.ts`
Unit test Vitest mencakup:
- `formatCompactTokens`, `formatUsd`, `formatDurationSec`, `formatRelativeTime`.
- `parseLogLines` (baris `[OUT]`, `[ERR]`, `[OUT] [RELAY_EVENT] ...`, mode `onlyRelayEvents = true`).
- `extractAgentCards` (empty telemetry -> 4 agen STANDBY; active + `isStale = true` -> `INTERRUPTED`).
- `extractTaskRuns` (sorting descending berdasarkan `finishedAt`/`startedAt`).

### `src/features/agent/useAgentData.ts`
Ekspor hooks React Query berikut:
- `fetchAndRecordAgyQuota(): Promise<QuotaItem[]>` — panggil `invoke("get_agy_quota")`, parse via `parseAgyQuota`, lalu fire-and-forget `recordAgyQuotaSnapshots(...)` (catch error agar tidak menggagalkan tampilan kuota).
- `useAgyQuotaQuery()` — `queryKey: ["agy-quota"]`, `queryFn: fetchAndRecordAgyQuota`, `refetchInterval: 300_000` (5 mnt), `staleTime: 30_000`, `retry: 1`, `refetchIntervalInBackground: false`.
- `useAgyBurnRateQuery(hoursBack = 168)` — `queryKey: ["agy-quota-snapshots", hoursBack]`, `queryFn: () => listAgyQuotaSnapshots(hoursBack)`.
- `useOpenCodeStatsQuery(days: 7 | 14 | 30)` — `queryKey: ["opencode-daily-stats", days]`, baca optional override `getSetting("opencode_db_path")`, panggil `invoke<OpenCodeDailyStatsResponse>("get_opencode_daily_stats", { days, overridePath })`, `refetchInterval: 300_000`, `refetchIntervalInBackground: false`.
- `useAgentProjects()` — baca `listAgentProjects()` + `getActiveAgentProjectId()`, beserta mutasi `addProject(path)`, `removeProject(id)`, `selectProject(id)` (menggunakan `useMutation` + invalidate queries).
- `useGitReposStatusQuery(paths: string[])` — `queryKey: ["git-repos-status", paths]`, `enabled: paths.length > 0`, `refetchInterval: 300_000`, `refetchIntervalInBackground: false`, plus mutasi `fetchRepo(path)` yang memanggil `invoke<GitFetchResult>("fetch_git_repo", { path })` lalu invalidate `["git-repos-status"]`.
- `useAgentTelemetryQuery(projectPath: string | null)` — `queryKey: ["agent-telemetry", projectPath]`, `enabled: Boolean(projectPath)`, polling adaptif: `refetchInterval: (query) => (query.state.data?.isRunning ? 2_000 : 10_000)`, `refetchIntervalInBackground: false`.

## 4. Batasan Ruang Lingkup (Out of Scope)
- Dilarang mengubah file di luar `allowed_files`.
- Dilarang mengubah komponen UI pada task ini (komponen UI dikerjakan di Task 50–53).
- Jangan mematahkan test eksisting `src/features/quota/quotaParser.test.ts`.

## 5. Acceptance Criteria (Checklist Audit `worker-tester`)
- [ ] **AC-1:** Semua tipe IPC Rust baru didefinisikan di `src/types/ipc.ts` dan cocok 1:1 dengan payload camelCase dari modul Rust Task 46–48.
- [ ] **AC-2:** `quotaParser.ts` mengisi `modelGroup`, `windowLabel`, `resetAt` secara backward-compatible; seluruh test `quotaParser.test.ts` tetap lulus.
- [ ] **AC-3:** `agentFormat.ts` & `agentFormat.test.ts` menguji formatting token/cost/waktu, parsing log `[RELAY_EVENT]`, Stale Guard `INTERRUPTED`, dan sorting `task_runs.json`.
- [ ] **AC-4:** `useAgentData.ts` menerapkan polling adaptif (2s running / 10s idle, pause di background) dan `npm run typecheck && npm test` lulus dengan exit code `0`.
