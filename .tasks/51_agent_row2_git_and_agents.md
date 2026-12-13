---
task_id: T51_agent_row2_git_and_agents
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - src/features/agent/GitProjectsStrip.tsx
  - src/features/agent/AgentStatusPanel.tsx
verification_command: npm run typecheck && npm test
---

# Task: Komponen Baris 2 Tab AI Agent (Strip Proyek Git Horizontal & Panel Status 4 Agent)

## 1. Tujuan
Membangun 2 komponen Baris 2 halaman AI Agent: `GitProjectsStrip.tsx` (60% lebar — strip geser horizontal kartu repo Git dengan tombol `+ Folder`, refresh manual, fetch on-demand + tooltip `.git/FETCH_HEAD`, dan pemilihan proyek aktif) serta `AgentStatusPanel.tsx` (40% lebar — 4 kartu padat 2-lini bertumpuk tanpa scroll untuk 4 agen utama, plus banner Stale Guard).

## 2. Referensi Konteks (Read-Only)
File berikut BOLEH dibaca oleh `worker-coder` dan `worker-tester` untuk mencocokkan signature, tipe data, dan pola kode eksisting, tetapi **DILARANG diedit**:
- `DESIGN.md` — token warna & tipografi Haven.
- `src/components/ui/Card.tsx`, `src/components/ui/Badge.tsx`, `src/components/ui/Tooltip.tsx`, `src/components/ui/Popover.tsx` — primitif UI eksisting.
- `src/db/repos/agentRepo.ts` — tipe `AgentProject`.
- `src/types/ipc.ts` — tipe `GitRepoStatus`, `AgentTelemetryResponse`.
- `src/lib/agentFormat.ts` — `extractAgentCards`, `formatDurationSec`, `formatRelativeTime`, `AgentCardViewModel`.
## Skill UI Wajib
- Baca dan terapkan skill `impeccable` (`D:\Users\bpratama\.config\opencode\skills\impeccable\SKILL.md`) untuk menjaga keterbacaan strip Proyek Git dan 4 kartu Status Agent padat 2-lini dengan kontras badge yang jelas sesuai `DESIGN.md`.
- Baca dan terapkan skill `animate-ui` (`D:\Users\bpratama\.agents\skills\animate-ui\SKILL.md`) hanya untuk mikro-interaksi hover kartu proyek, state tombol Fetch, dan indikator status aktif agen tanpa menambah dependency baru.

## 3. Spesifikasi Teknis (Per File di `allowed_files`)

### `src/features/agent/GitProjectsStrip.tsx`
- Props:
  - `projects: AgentProject[]`
  - `statuses: Map<string, GitRepoStatus>` (dipetakan berdasarkan `project.path`)
  - `activeProjectId: string | null`
  - `isFetchingStatus: boolean`
  - `fetchingRepoPath: string | null` (untuk spinner tombol Fetch per kartu)
  - `onSelectProject: (id: string) => void`
  - `onAddFolder: () => void`
  - `onRemoveProject: (id: string) => void`
  - `onRefreshAll: () => void`
  - `onFetchRepo: (path: string) => void`
- Layout (`Card compact className="flex h-full min-h-0 flex-col gap-2 overflow-hidden"`):
  - Header 1 baris: judul `"Proyek Git"` + badge jumlah repo + tombol **`+ Folder`** (ikon `FolderPlus`) + tombol **Refresh** (`RefreshCw`, spin saat `isFetchingStatus`).
  - Kontainer kartu horizontal: `flex flex-1 min-h-0 gap-2.5 overflow-x-auto pb-1`.
  - Jika `projects.length === 0`: empty state terpusat dengan tombol CTA `"+ Tambah Folder Repo"`.
  - Tiap kartu repo (`w-[270px] shrink-0 flex flex-col justify-between rounded-[var(--radius-control)] border p-2.5 text-left transition-colors cursor-pointer`):
    - Highlight border/ring `border-sage-strong bg-sage-soft/25` saat `project.id === activeProjectId`, dan `border-sand bg-cream hover:border-sage` saat tidak aktif.
    - **Baris atas kartu:** Nama repo (`font-semibold text-sm truncate`), tombol hapus kecil (`Trash2`/`X`, `stopPropagation`), dan tombol **Fetch** kecil (`CloudDownload`/`RefreshCw`, `stopPropagation`, dibungkus `Tooltip` yang menampilkan `"Fetch terakhir: {formatRelativeTime(status.lastFetchedMs)}"` atau `"Belum pernah fetch"`).
    - **Branch & Sync:** Badge branch aktif (`GitBranch` + `currentBranch`), indikator daftar branch lokal (Popover kecil atau badge `+{n} branch` dengan tooltip daftar `localBranches`), badge working tree (`Bersih` hijau atau `S:{staged} M:{unstaged} ?:{untracked}` warna warn), dan badge ahead/behind (`↑{ahead} ↓{behind}` bila > 0).
    - **Histori Commit Terakhir:** Daftar ringkas 2–3 commit terakhir (`shortHash`, `subject` truncate, `formatRelativeTime(committedAt)`).
    - Jika `!status.isGitRepo` atau `status.error`: tampilkan badge `"Bukan repo Git"` / pesan error ringkas tanpa merusak kartu lain.

### `src/features/agent/AgentStatusPanel.tsx`
- Props:
  - `projectName: string | null`
  - `telemetry: AgentTelemetryResponse | undefined`
  - `isLoading: boolean`
- Layout (`Card compact className="flex h-full min-h-0 flex-col gap-1.5 overflow-hidden"`):
  - Header 1 baris: judul `"Status Agent"` + nama proyek aktif (truncate) + badge ringkas status pipeline (`WORKING` / `INTERRUPTED` / `IDLE`).
  - Jika `telemetry?.isStale`: tampilkan strip peringatan kuning padat 1 baris (`Stale Guard: {telemetry.staleReason}`).
  - Empty state non-error:
    - Jika `!projectName`: `"Pilih proyek Git di kiri untuk memantau status agent."`
    - Jika `telemetry && !telemetry.hasTmpDir && !telemetry.hasTelemetry`: `"Belum ada telemetry OpenCode (.tmp/) di proyek ini."`
  - Daftar kartu agent (`const cards = extractAgentCards(telemetry)`):
    - Jika `cards.length <= 4`: gunakan `grid flex-1 min-h-0 grid-rows-4 gap-1.5 overflow-hidden` agar 4 kartu utama terkunci tanpa scroll vertikal (padat ~56px/kartu di 768p, lega ~85px di 1080p).
    - Jika `cards.length > 4`: gunakan `flex flex-1 min-h-0 flex-col gap-1.5 overflow-y-auto pr-0.5`.
    - Setiap baris-card (padat 2 lini, `rounded-[var(--radius-control)] border border-sand bg-cream/70 px-2.5 py-1.5 flex flex-col justify-center gap-0.5 min-h-0`):
      - **Lini 1:** Nama agen (`font-semibold text-xs text-forest shrink-0`) + badge status berwarna (`WORKING`/`PASS`/`READY_*` -> sage; `RETRYING`/`BLOCKED`/`INTERRUPTED` -> warn; `FAIL`/`REJECTED`/`TIMEOUT`/`*ERROR` -> danger; `STANDBY`/`IDLE` -> neutral) + tugas aktif (`activeTaskId ?? "—"`, monospace kecil) + aktivitas (`activity`, `truncate text-[11px] text-forest-muted`).
      - **Lini 2:** `"Terakhir:"` + `lastTaskId ?? "belum ada"` + badge `lastVerdict` (bila ada) + metadata kanan (`formatRelativeTime(lastFinishedAt)` · `formatDurationSec(lastDurationSec)` · `retry {lastRetryCount}`).

## 4. Batasan Ruang Lingkup (Out of Scope)
- Dilarang mengubah file di luar `allowed_files`.
- Jangan memanggil `invoke` atau `@tauri-apps/plugin-dialog` langsung dari kedua komponen ini; aksi diteruskan lewat props callback.

## 5. Acceptance Criteria (Checklist Audit `worker-tester`)
- [ ] **AC-1:** `GitProjectsStrip.tsx` merender strip geser horizontal kartu repo lengkap dengan branch aktif, daftar branch lokal, status working tree, ahead/behind, histori commit terakhir, tombol `+ Folder`, refresh manual, Fetch on-demand + tooltip `.git/FETCH_HEAD`, dan seleksi proyek aktif.
- [ ] **AC-2:** `AgentStatusPanel.tsx` merender 4 baris-card padat 2-lini tanpa scroll untuk `<= 4` agen (`grid-rows-4`), mengaktifkan scroll internal hanya jika `> 4` agen, dan menampilkan banner Stale Guard bila `isStale === true`.
- [ ] **AC-3:** Empty state non-error tampil rapi saat belum ada proyek dipilih atau proyek belum memiliki folder `.tmp/`.
- [ ] **AC-4:** `npm run typecheck && npm test` lulus dengan exit code `0`.
