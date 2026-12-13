---
task_id: T53_agent_page_assembly
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - src/features/agent/AgentPage.tsx
  - src/app/AppShell.tsx
  - src/features/quota/QuotaCard.tsx
verification_command: npm run typecheck && npm test
---

# Task: Perakitan `AgentPage.tsx`, Bypass `DriftColumn` di `AppShell.tsx` & Sync Snapshot di `QuotaCard.tsx`

## 1. Tujuan
Merakit seluruh komponen Baris 1–3 ke dalam `AgentPage.tsx` dengan aturan viewport responsif tanpa scroll vertikal di desktop 1080p (dan safety net `min-h-[640px]` untuk 768p/DPI tinggi), membypass wrapper padding `DriftColumn` di `AppShell.tsx` untuk tab `agent`, serta menghubungkan `QuotaCard.tsx` di Home ke `fetchAndRecordAgyQuota` agar snapshot kuota juga terekam dari tab Home.

## 2. Referensi Konteks (Read-Only)
File berikut BOLEH dibaca oleh `worker-coder` dan `worker-tester` untuk mencocokkan signature, tipe data, dan pola kode eksisting, tetapi **DILARANG diedit**:
- `docs/agent-page-spec.md` — spesifikasi lengkap layout 3 baris, proporsi grid, dan breakpoint.
- `src/features/agent/useAgentData.ts` — hooks `fetchAndRecordAgyQuota`, `useAgyQuotaQuery`, `useAgyBurnRateQuery`, `useOpenCodeStatsQuery`, `useAgentProjects`, `useGitReposStatusQuery`, `useAgentTelemetryQuery`.
- `src/features/agent/AgyQuotaCompactCard.tsx`, `AgyBurnRateChart.tsx`, `OpenCodeDailyChart.tsx`.
- `src/features/agent/GitProjectsStrip.tsx`, `AgentStatusPanel.tsx`.
- `src/features/agent/AgentLogPanel.tsx`.
- `src/app/AppShell.tsx` — cek percabangan `activeTab === "home"`.

## 3. Spesifikasi Teknis (Per File di `allowed_files`)

### `src/app/AppShell.tsx`
- Pada bagian render tab aktif (sekitar baris 46):
  Ubah kondisi `{activeTab === "home" ? (` menjadi `{activeTab === "home" || activeTab === "agent" ? (` agar tab `agent` melewati padding luar `DriftColumn` sama seperti `home`.
- Jangan ubah struktur lain di `AppShell.tsx`.

### `src/features/quota/QuotaCard.tsx`
- Import `fetchAndRecordAgyQuota` dari `../agent/useAgentData`.
- Ganti `queryFn: fetchAgyQuota` menjadi `queryFn: fetchAndRecordAgyQuota` (hapus helper lokal `fetchAgyQuota` yang tidak terpakai) agar setiap kali kuota AGY sukses diambil dari `HomePage`, snapshot juga otomatis terekam ke `agy_quota_snapshots` (dengan dedup `<15 menit` dan prune 30 hari).
- Pertahankan tampilan, props, `queryKey: ["agy-quota"]`, dan interval `QuotaCard` persis seperti sebelumnya.

### `src/features/agent/AgentPage.tsx`
- Import `open` dari `@tauri-apps/plugin-dialog` dan `toast` dari `sonner`.
- Kelola state:
  - `openCodeDays: 7 | 14 | 30` (default `7`)
  - `fetchingRepoPath: string | null`
- Hubungkan seluruh hook dari `./useAgentData`:
  - `useAgyQuotaQuery()`, `useAgyBurnRateQuery(168)`, `useOpenCodeStatsQuery(openCodeDays)`
  - `useAgentProjects()` -> tentukan `activeProject`: cari berdasarkan `activeProjectId`, fallback ke `projects[0] ?? null`.
  - `useGitReposStatusQuery(projects.map((p) => p.path))` -> buat `Map<string, GitRepoStatus>` via `useMemo`.
  - `useAgentTelemetryQuery(activeProject?.path ?? null)`.
- Handler `handleAddFolder`:
  - Panggil `open({ directory: true, multiple: false, title: "Pilih Folder Repository Git" })`.
  - Jika string path dipilih, panggil `addProject(selected)`, lalu `selectProject(created.id)`, dan tampilkan toast sukses ringan. Tangani error dengan `toast.error`.
- Handler `handleFetchRepo(path)`:
  - Set `fetchingRepoPath(path)`, jalankan `fetchRepo(path)`, tampilkan `toast.success` / `toast.error` sesuai `res.ok`, lalu reset `fetchingRepoPath(null)` di `finally`.
- **Layout 3 Baris (tanpa sub-header `<h1>` global):**
  - Wrapper luar:
    `className="mx-auto w-full max-w-[1600px] px-3 pb-3 pt-2 lg:h-[calc(100dvh-60px)] lg:overflow-y-auto"`
  - Grid utama 3 baris:
    `className="grid gap-2.5 lg:h-full lg:min-h-[640px] lg:grid-rows-[minmax(160px,26fr)_minmax(256px,42fr)_minmax(190px,32fr)]"`
  - **Baris 1 (`className="grid min-h-0 grid-cols-1 gap-2.5 lg:grid-cols-[2fr_4fr_4fr]"`):**
    - `AgyQuotaCompactCard`
    - `AgyBurnRateChart`
    - `OpenCodeDailyChart`
  - **Baris 2 (`className="grid min-h-0 grid-cols-1 gap-2.5 lg:grid-cols-[3fr_2fr]"`):**
    - `GitProjectsStrip`
    - `AgentStatusPanel`
  - **Baris 3 (`className="min-h-0"`):**
    - `AgentLogPanel`
- Ekspor `AgentPage` (named + default export).

## 4. Batasan Ruang Lingkup (Out of Scope)
- Dilarang mengubah file di luar `allowed_files`.
- Jangan tambahkan sub-header `<h1>` global yang memakan ruang vertikal di atas Baris 1.

## 5. Acceptance Criteria (Checklist Audit `worker-tester`)
- [ ] **AC-1:** `AppShell.tsx` membypass wrapper `DriftColumn` untuk `activeTab === "agent"` (seperti `home`).
- [ ] **AC-2:** `QuotaCard.tsx` memakai `fetchAndRecordAgyQuota` agar pengambilan kuota dari Home ikut merekam snapshot ke `haven.db`.
- [ ] **AC-3:** `AgentPage.tsx` merakit seluruh 3 baris dengan proporsi `20/40/40`, `60/40`, `100%`, wrapper `lg:h-[calc(100dvh-60px)] lg:overflow-y-auto`, safety net `lg:min-h-[640px]`, dan picker folder native via `@tauri-apps/plugin-dialog`.
- [ ] **AC-4:** `npm run typecheck && npm test` lulus dengan exit code `0`.
