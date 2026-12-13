---
task_id: T57_heatmap_math_and_ipc
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - src/types/ipc.ts
  - src/lib/activityHeatmap.ts
  - src/lib/activityHeatmap.test.ts
  - src/features/agent/useAgentData.ts
verification_command: npm run typecheck && npm test
---

# Task: Tipe IPC, Utilitas Normalisasi Heatmap (`activityHeatmap.ts`), & Hook Query

## 1. Tujuan
Menambahkan kontrak tipe IPC untuk Activity Heatmap, modul fungsi murni untuk perhitungan skor berbobot, normalisasi level 0–4 (kuartil adaptif P25/P50/P75 + fallback ambang minimum saat hari aktif `< 4`), pembentuk grid mingguan 7×N (potong dari kanan hingga 52 minggu), pencocokan tanggal `TaskRunRow`, unit test Vitest, serta React Query hook `useAgentActivityHeatmapQuery`.

## 2. Referensi Konteks (Read-Only)
File berikut BOLEH dibaca oleh `worker-coder` dan `worker-tester` untuk mencocokkan signature, tipe data, dan pola kode eksisting, tetapi **DILARANG diedit**:
- `src-tauri/src/activity_heatmap.rs` — pastikan nama field JSON (`camelCase`) pada `ActivityHeatmapDay` dan `ActivityHeatmapResponse` cocok 100%.
- `src/lib/agentFormat.ts` — tipe `TaskRunRow` (`finishedAt`, `startedAt`).
- `src/db/repos/settingsRepo.ts` — `getSetting("opencode_db_path")`.

## 3. Spesifikasi Teknis (Per File di `allowed_files`)

### `src/types/ipc.ts`
Tambahkan tipe berikut di akhir file:
```ts
export type ActivitySourceFilter = "all" | "agy" | "opencode" | "haven";

export interface ActivityHeatmapDay {
  date: string;
  opencodeMessages: number;
  opencodeTokens: number;
  opencodeCost: number;
  havenTasks: number;
  agySteps: number;
  agyFallbackUsed: boolean;
}

export interface ActivityHeatmapResponse {
  days: ActivityHeatmapDay[];
  agySource: "transcripts" | "quota_fallback" | "none";
  opencodeStatus: "ok" | "missing" | "schema_unsupported" | "error";
  projectsScanned: number;
  updatedAt: string;
}
```

### `src/lib/activityHeatmap.ts`
Buat modul helper murni dengan ekspor berikut:
1. **Konstanta & Tipe:**
   - `export type HeatmapLevel = 0 | 1 | 2 | 3 | 4;`
   - `export interface HeatmapCell`:
     - `date: string` (`YYYY-MM-DD`)
     - `inFuture: boolean`
     - `score: number`
     - `level: HeatmapLevel`
     - `day: ActivityHeatmapDay` (isi nol bila tanggal belum ada di respons)
   - `export interface HeatmapMonthLabel { weekIndex: number; label: string }`
   - `export interface HeatmapGridModel`:
     - `weeks: HeatmapCell[][]` (setiap elemen adalah kolom minggu berisi 7 sel, index 0 = Senin .. index 6 = Minggu)
     - `monthLabels: HeatmapMonthLabel[]`
     - `activeDays: number` (jumlah hari dengan `score > 0` dalam rentang yang ditampilkan)
     - `totalScore: number`
     - `currentStreak: number` (jumlah hari beruntun aktif berakhir hari ini, atau berakhir kemarin jika hari ini belum aktif)

2. **Skor berbobot (`computeActivityScore(day: ActivityHeatmapDay, source: ActivitySourceFilter): number`):**
   - `"all"`: `day.havenTasks * 10 + day.opencodeMessages * 1 + day.agySteps * 0.5`
   - `"haven"`: `day.havenTasks * 10`
   - `"opencode"`: `day.opencodeMessages * 1`
   - `"agy"`: `day.agySteps * 0.5`
   - Guard nilai negatif/NaN -> clamp minimal `0`.

3. **Normalisasi Level 0–4 (`computeScoreLevel(score: number, thresholds: [number, number, number]): HeatmapLevel` dan `computeLevelThresholds(activeScores: number[], source: ActivitySourceFilter): [number, number, number]`):**
   - Jika `score <= 0` -> kembalikan `0`.
   - `thresholds = [t1, t2, t3]` membagi level:
     - `score <= t1` -> `1`
     - `score <= t2` -> `2`
     - `score <= t3` -> `3`
     - `score > t3` -> `4`
   - **Ambang lantai minimum (fallback saat jumlah hari aktif `< 4`, dan juga menjadi batas bawah agar hari sepi tidak langsung mentok level 4):**
     - `"all"`: `[10, 30, 75]`
     - `"haven"`: `[10, 30, 60]` (1, 3, 6 task)
     - `"opencode"`: `[10, 30, 80]` (10, 30, 80 pesan)
     - `"agy"`: `[10, 30, 75]` (20, 60, 150 step)
   - Jika `activeScores.length < 4`: langsung kembalikan ambang fallback untuk `source`.
   - Jika `activeScores.length >= 4`: hitung persentil `P25`, `P50`, `P75` (sort ascending, interpolasi linear pada indeks `p * (n - 1)`), lalu terapkan lantai minimum `Math.max(p25, floor[0])`, `Math.max(p50, floor[1], t1)`, `Math.max(p75, floor[2], t2)` agar hasil monoton naik dan tidak bias ke level 4 bila semua hari bernilai kecil.

4. **Pembentuk Grid Mingguan (`buildHeatmapGrid(days: ActivityHeatmapDay[], source: ActivitySourceFilter, weekCount: number, today?: Date): HeatmapGridModel`):**
   - `safeWeeks = Math.max(1, Math.min(52, Math.floor(weekCount)))`.
   - Tentukan tanggal lokal `today` (default `new Date()`), selaraskan akhir grid ke hari **Minggu** dari minggu berjalan (sel setelah `today` ditandai `inFuture: true`, `score: 0`, `level: 0`).
   - Mulai dari hari **Senin** sejauh `(safeWeeks - 1) * 7` hari sebelum Senin minggu berjalan -> total `safeWeeks` kolom × 7 baris.
   - Hitung `thresholds` menggunakan seluruh `activeScores` dari sel tidak-masa-depan di dalam `safeWeeks` yang ditampilkan.
   - Buat `monthLabels` dengan nama bulan singkat bahasa Indonesia (`Jan`, `Feb`, `Mar`, `Apr`, `Mei`, `Jun`, `Jul`, `Agu`, `Sep`, `Okt`, `Nov`, `Des`) setiap kali bulan berganti pada awal kolom minggu (lewati label pertama jika jaraknya < 2 kolom dari label berikutnya agar teks tidak bertumpuk).
   - Hitung `activeDays`, `totalScore`, dan `currentStreak`.

5. **Helper Pencocokan Tanggal Riwayat Task (`toLocalDateKey(isoOrMs: string | number | null | undefined): string | null` dan `taskRunMatchesDate(row: Pick<TaskRunRow, "finishedAt" | "startedAt">, dateKey: string | null): boolean`):**
   - Jika `dateKey === null`, `taskRunMatchesDate` selalu kembalikan `true`.
   - Konversi `row.finishedAt ?? row.startedAt` ke tanggal lokal `YYYY-MM-DD`; kembalikan `true` bila sama dengan `dateKey`.

### `src/lib/activityHeatmap.test.ts`
Tulis unit test Vitest yang menguji:
- `computeActivityScore`: mode `"all"`, `"haven"`, `"opencode"`, `"agy"`, dan guard nilai negatif/nol.
- `computeLevelThresholds` & `computeScoreLevel`:
  - `score === 0` -> level `0`.
  - `< 4` hari aktif -> memakai fallback ambang minimum (skor kecil 5 pada `"all"` masuk level `1`, bukan level `4`).
  - `>= 4` hari aktif dengan rentang tinggi -> memakai kuartil adaptif `P25/P50/P75` yang membedakan level `1..4`.
- `buildHeatmapGrid`:
  - Jumlah kolom tepat sesuai `weekCount` (dan clamp ke `1..52`), tiap kolom berisi 7 sel (Senin..Minggu).
  - Sel setelah `today` memiliki `inFuture: true` dan `level: 0`.
  - `currentStreak` menghitung hari beruntun dengan benar (baik saat hari ini aktif maupun saat hari ini 0 tetapi kemarin aktif).
  - Pemotongan dari kanan (`weekCount = 12` vs `26`) tetap berakhir di minggu `today`.
- `taskRunMatchesDate`: cocok dengan `finishedAt`, fallback ke `startedAt`, dan `dateKey === null` selalu `true`.

### `src/features/agent/useAgentData.ts`
- Import `ActivityHeatmapResponse` dari `../../types/ipc`.
- Tambahkan hook:
  ```ts
  export function useAgentActivityHeatmapQuery() {
    return useQuery({
      queryKey: ["agent-activity-heatmap"],
      queryFn: async () => {
        const opencodeOverridePath = await getSetting("opencode_db_path");
        return invoke<ActivityHeatmapResponse>("get_agent_activity_heatmap", {
          opencodeOverridePath,
        });
      },
      refetchInterval: 300_000,
      staleTime: 60_000,
      refetchIntervalInBackground: false,
    });
  }
  ```

## 4. Batasan Ruang Lingkup (Out of Scope)
- Dilarang membuat, mengubah, atau menghapus file di luar `allowed_files`.
- Jangan ubah hook eksisting di `useAgentData.ts`.
- Jangan menulis komponen UI React di task ini.

## 5. Acceptance Criteria (Checklist Audit `worker-tester`)
- [ ] **AC-1:** `src/types/ipc.ts` mengekspor `ActivitySourceFilter`, `ActivityHeatmapDay`, dan `ActivityHeatmapResponse` sesuai payload Rust.
- [ ] **AC-2:** `src/lib/activityHeatmap.ts` mengimplementasikan skor berbobot (`Haven ×10 + OpenCode ×1 + AGY ×0.5`), kuartil adaptif `P25/P50/P75` per filter aktif dengan fallback lantai minimum saat `< 4` hari aktif, grid mingguan 7×N (Senin–Minggu, clamp 1..52), dan `taskRunMatchesDate`.
- [ ] **AC-3:** `src/lib/activityHeatmap.test.ts` menguji seluruh skenario normal dan edge case di atas.
- [ ] **AC-4:** `useAgentActivityHeatmapQuery` tersedia di `src/features/agent/useAgentData.ts` dan `npm run typecheck && npm test` lulus dengan exit code `0`.
