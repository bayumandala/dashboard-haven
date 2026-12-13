---
task_id: T50_agent_row1_quota_charts
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - src/features/agent/AgyQuotaCompactCard.tsx
  - src/features/agent/AgyBurnRateChart.tsx
  - src/features/agent/OpenCodeDailyChart.tsx
verification_command: npm run typecheck && npm test
---

# Task: Komponen Baris 1 Tab AI Agent (Kuota AGY Padat, Grafik Burn Rate AGY & Grafik Harian OpenCode)

## 1. Tujuan
Membangun 3 komponen visual untuk Baris 1 halaman AI Agent (20% Kuota AGY Pro padat, 40% Grafik Burn Rate AGY pure SVG, 40% Grafik Harian OpenCode pure SVG dengan switch `7H | 14H | 30H` dan toggle `Tokens | Cost`) yang hemat ruang vertikal agar muat di 1366×768 maupun 1920×1080 tanpa scroll.

## 2. Referensi Konteks (Read-Only)
File berikut BOLEH dibaca oleh `worker-coder` dan `worker-tester` untuk mencocokkan signature, tipe data, dan pola kode eksisting, tetapi **DILARANG diedit**:
- `DESIGN.md` — token warna Haven (`cream`, `sand`, `forest`, `forest-muted`, `sage`, `sage-strong`, `sage-soft`, `warn`, `warn-strong`, `danger`).
- `src/features/quota/QuotaCard.tsx` — warna progress bar (`bg-danger` <=20, `bg-warn` <=40, `bg-sage` >40) dan struktur data `QuotaItem`.
- `src/features/analytics/AnalyticsPage.tsx` — pola pure SVG chart responsif menggunakan CSS variable token Haven (`var(--color-sage-strong)`, `var(--color-sand)`, dll.).
- `src/components/ui/Card.tsx`, `src/components/ui/Badge.tsx`, `src/components/ui/Tooltip.tsx` — primitif UI eksisting.
- `src/lib/agentFormat.ts` — `formatCompactTokens`, `formatUsd`.
- `src/db/repos/agentRepo.ts` — tipe `AgyQuotaSnapshot`.
- `src/types/ipc.ts` — tipe `OpenCodeDailyStatsResponse`, `OpenCodeDailyPoint`.
## Skill UI Wajib
- Baca dan terapkan skill `impeccable` (`D:\Users\bpratama\.config\opencode\skills\impeccable\SKILL.md`) untuk hierarki tipografi, kontras warna, dan kerapatan kartu kuota serta grafik SVG agar tetap sesuai `DESIGN.md`.
- Baca dan terapkan skill `animate-ui` (`D:\Users\bpratama\.agents\skills\animate-ui\SKILL.md`) hanya untuk mikro-transisi halus pada switch rentang `7H/14H/30H` dan hover tooltip tanpa menambah dependency baru atau merusak batas tinggi Baris 1.

## 3. Spesifikasi Teknis (Per File di `allowed_files`)

### `src/features/agent/AgyQuotaCompactCard.tsx`
- Props: `{ items: QuotaItem[]; isLoading: boolean; isFetching: boolean; isError: boolean; onRefresh: () => void }`
- Layout padat (`Card compact className="flex h-full min-h-0 flex-col justify-between gap-2 overflow-hidden"`):
  - Header ringkas (1 baris): judul `"Kuota AGY Pro"` + tombol refresh kecil (`RefreshCw`, `animate-spin` saat `isFetching`, dibungkus `Tooltip`).
  - Daftar bucket padat (Gemini 5h/Weekly, Claude 5h/Weekly): tiap item 1 baris label + persentase `tabular-nums`, progress bar tipis (`h-1.5`), dan teks reset (`text-[10px] text-forest-muted truncate`).
  - State loading / error / kosong: teks ringkas non-invasif agar tidak meluap dari tinggi kartu.

### `src/features/agent/AgyBurnRateChart.tsx`
- Props: `{ snapshots: AgyQuotaSnapshot[]; isLoading: boolean }`
- Pure SVG area/line chart (zero library eksternal), `Card compact className="flex h-full min-h-0 flex-col gap-1.5 overflow-hidden"`:
  - Header 1 baris: judul `"Burn Rate AGY"` + legend warna ringkas per seri utama (mis. `Gemini - 5h` pakai `var(--color-sage-strong)`, `Claude - 5h` pakai `var(--color-warn-strong)`, atau filter chip kecil `5h | Weekly` jika keduanya ada).
  - Area SVG `flex-1 min-h-0`: `<svg viewBox="0 0 420 120" preserveAspectRatio="none" className="h-full w-full">` (atau aspect-ratio aman dengan grid horizontal 0% / 50% / 100%, area fill semi-transparan untuk seri pertama, garis `polyline`, dan titik interaktif dengan `<title>` / hover state menampilkan waktu & `%`).
  - Empty state: jika `snapshots.length < 2`, tampilkan pesan singkat terpusat `"Menunggu minimal 2 snapshot kuota untuk menampilkan tren burn rate."`.

### `src/features/agent/OpenCodeDailyChart.tsx`
- Props: `{ stats: OpenCodeDailyStatsResponse | undefined; isLoading: boolean; days: 7 | 14 | 30; onDaysChange: (d: 7 | 14 | 30) => void }`
- State internal: `metric: "tokens" | "cost"` (default `"tokens"`).
- Pure SVG bar chart, `Card compact className="flex h-full min-h-0 flex-col gap-1.5 overflow-hidden"`:
  - Header 1 baris memuat langsung kontrol:
    - Judul `"OpenCode Harian"` + ringkasan total periode (`formatCompactTokens` atau `formatUsd`).
    - Segmented kecil `7H | 14H | 30H` dan toggle `Tokens | Cost`.
  - Isi tanggal kosong agar jumlah bar selalu lengkap sesuai rentang `7 | 14 | 30` hari terakhir (hari tanpa aktivitas bernilai `0`).
  - Setiap bar mendukung hover tooltip (native `<title>` atau state hover overlay) yang menampilkan tanggal, total token, rincian (`Input`, `Output`, `Reasoning`, `Cache Read`, `Cache Write`), jumlah pesan, dan `Cost USD`.
  - Empty states non-error:
    - `stats?.status === "missing"`: tampilkan `"opencode.db tidak ditemukan"` + path yang dicari (`stats.dbPath`, `truncate`).
    - `stats?.status === "schema_unsupported"`: tampilkan `"Skema opencode.db belum didukung"`.
    - `stats?.status === "error"`: tampilkan pesan `stats.error` ringkas.
    - Semua hari bernilai `0`: tampilkan `"Belum ada aktivitas OpenCode pada {days}H terakhir."`.

## 4. Batasan Ruang Lingkup (Out of Scope)
- Dilarang menambah library chart eksternal (`recharts`, `chart.js`, dll.) ke `package.json`.
- Dilarang mengubah file di luar `allowed_files`.
- Jangan memanggil `invoke` langsung dari komponen presentational ini; seluruh data diterima lewat props.

## 5. Acceptance Criteria (Checklist Audit `worker-tester`)
- [ ] **AC-1:** `AgyQuotaCompactCard.tsx` merender versi padat kuota AGY Pro (progress bar, persentase, countdown reset, tombol refresh) tanpa overflow vertikal.
- [ ] **AC-2:** `AgyBurnRateChart.tsx` merender grafik area/line pure SVG dari `AgyQuotaSnapshot[]` beserta empty state bila `< 2` snapshot.
- [ ] **AC-3:** `OpenCodeDailyChart.tsx` merender bar chart pure SVG lengkap dengan kontrol `7H | 14H | 30H`, toggle `Tokens | Cost`, tooltip rincian token (input/output/reasoning/cache), dan empty state untuk `missing`/`schema_unsupported`/kosong.
- [ ] **AC-4:** `npm run typecheck && npm test` lulus dengan exit code `0`.
