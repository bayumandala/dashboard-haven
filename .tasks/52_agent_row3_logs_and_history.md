---
task_id: T52_agent_row3_logs_and_history
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - src/features/agent/AgentLogPanel.tsx
verification_command: npm run typecheck && npm test
---

# Task: Komponen Baris 3 Tab AI Agent (`AgentLogPanel.tsx` — Switch 2 Mode: Log & Riwayat Task)

## 1. Tujuan
Membangun komponen Baris 3 halaman AI Agent (`AgentLogPanel.tsx`) dengan segmented switch 2 mode utama (`Log` | `Riwayat Task`), di mana mode `Log` memiliki sub-toggle `Tabel | Raw`, filter `[RELAY_EVENT]`, tombol Copy, auto-scroll, dan badge sumber file (`live_stream.log` / `last_run.log`), sedangkan `Riwayat Task` menampilkan tabel terurut dari `.tmp/task_runs.json`.

## 2. Referensi Konteks (Read-Only)
File berikut BOLEH dibaca oleh `worker-coder` dan `worker-tester` untuk mencocokkan signature, tipe data, dan pola kode eksisting, tetapi **DILARANG diedit**:
- `DESIGN.md` — token warna & gaya tabel/badge Haven.
- `src/components/ui/Card.tsx`, `src/components/ui/Badge.tsx` — primitif UI eksisting.
- `src/types/ipc.ts` — tipe `AgentTelemetryResponse`.
- `src/lib/agentFormat.ts` — `parseLogLines`, `extractTaskRuns`, `formatDurationSec`, `formatRelativeTime`.
## Skill UI Wajib
- Baca dan terapkan skill `impeccable` (`D:\Users\bpratama\.config\opencode\skills\impeccable\SKILL.md`) untuk keterbacaan tabel Log/Riwayat Task, alignment kolom monospace, dan tampilan empty state non-error sesuai `DESIGN.md`.
- Baca dan terapkan skill `animate-ui` (`D:\Users\bpratama\.agents\skills\animate-ui\SKILL.md`) hanya untuk transisi switch tab `Log | Riwayat Task` dan toggle `Tabel | Raw` (dilarang menganimasi per baris log agar performa live stream tetap ringan).

## 3. Spesifikasi Teknis (Per File di `allowed_files`)

### `src/features/agent/AgentLogPanel.tsx`
- Props:
  - `projectName: string | null`
  - `telemetry: AgentTelemetryResponse | undefined`
  - `isLoading: boolean`
- State internal:
  - `activeMode: "log" | "history"` (default `"log"`)
  - `logView: "table" | "raw"` (default `"table"`)
  - `onlyRelayEvents: boolean` (default `false`)
  - `autoScroll: boolean` (default `true`)
  - `copied: boolean` (feedback 1.5s saat tombol Copy ditekan)
- Layout (`Card compact className="flex h-full min-h-0 flex-col gap-2 overflow-hidden"`):
  - **Header 1 baris (`shrink-0 flex flex-wrap items-center justify-between gap-2`):**
    - Kiri: Segmented switch 2 mode (`Log` | `Riwayat Task`) + badge sumber file aktif saat di mode `Log` (`live_stream.log` warna sage jika `activeLogSource === "live_stream"`, `last_run.log` warna neutral jika `"last_run"`, atau `"Belum ada log"`).
    - Kanan (tampil saat `activeMode === "log"`):
      - Sub-toggle `Tabel | Raw`
      - Toggle button filter `[RELAY_EVENT]` (highlight saat aktif)
      - Toggle button `Auto-scroll`
      - Tombol `Copy` (salin teks log terfilter ke `navigator.clipboard.writeText(...)` dengan `try/catch`)
  - **Area Konten (`flex-1 min-h-0 overflow-y-auto rounded-[var(--radius-control)] border border-sand bg-cream/50`):**
    - Gunakan `useEffect` untuk auto-scroll `containerRef.current.scrollTop = containerRef.current.scrollHeight` saat `autoScroll && activeMode === "log"` dan panjang `logLines` berubah.
    - **Empty state non-error:**
      - Jika `!projectName`: `"Pilih proyek Git untuk melihat log dan riwayat task."`
      - Jika `telemetry && !telemetry.hasTmpDir && !telemetry.hasTelemetry`: `"Belum ada folder .tmp/ pada proyek ini."`
    - **Mode `Log` -> Sub-view `Tabel`:**
      - Parse via `parseLogLines(telemetry?.logLines ?? [], onlyRelayEvents)`.
      - Tabel sticky header (`sticky top-0 bg-cream`): kolom `#` (lebar sempit, `tabular-nums`), `Tag` (badge berwarna: `RELAY_EVENT` sage, `ERR` danger, `OUT` neutral, `SYS` warn), dan `Pesan` (`font-mono text-[11px] break-words`).
      - Jika hasil kosong: tampilkan `onlyRelayEvents ? "Belum ada baris [RELAY_EVENT]." : "Belum ada baris log."`.
    - **Mode `Log` -> Sub-view `Raw`:**
      - `<pre className="p-2.5 font-mono text-[11px] leading-relaxed text-forest whitespace-pre-wrap break-words">` menampilkan baris yang sudah difilter (`rawLines.join("\n")`).
    - **Mode `Riwayat Task`:**
      - Ekstrak via `extractTaskRuns(telemetry?.taskRuns)`.
      - Tabel sticky header: kolom `Task` (`taskName`, tooltip `taskFile`), `Status` (badge), `Relay` (badge), `Durasi` (`formatDurationSec`), `File` (`gitDeltaCount`), `Waktu` (`formatRelativeTime(finishedAt ?? startedAt)`).
      - Jika kosong: `"Belum ada riwayat eksekusi di .tmp/task_runs.json."`.

## 4. Batasan Ruang Lingkup (Out of Scope)
- Dilarang mengubah file di luar `allowed_files`.
- Jangan membuat 3 tab terpisah di header utama; gunakan tepat 2 mode utama (`Log` | `Riwayat Task`) dengan sub-toggle `Tabel | Raw` di dalam `Log`.

## 5. Acceptance Criteria (Checklist Audit `worker-tester`)
- [ ] **AC-1:** Header memuat segmented switch tepat 2 mode (`Log` | `Riwayat Task`), dan saat `Log` aktif memuat sub-toggle `Tabel | Raw`, filter `[RELAY_EVENT]`, `Auto-scroll`, `Copy`, serta badge sumber file (`live_stream.log`/`last_run.log`).
- [ ] **AC-2:** Sub-view `Tabel` menampilkan kolom `#`, `Tag`, `Pesan` dari `parseLogLines`, dan sub-view `Raw` menampilkan `<pre>` monospace dengan scroll internal dan auto-scroll.
- [ ] **AC-3:** Mode `Riwayat Task` menampilkan tabel terurut dari `extractTaskRuns` dengan empty state non-error bila belum ada `.tmp/` atau `task_runs.json`.
- [ ] **AC-4:** `npm run typecheck && npm test` lulus dengan exit code `0`.
