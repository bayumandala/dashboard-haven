---
task_id: T58_heatmap_ui_and_sync
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - src/features/agent/ActivityHeatmapCard.tsx
  - src/features/agent/AgentLogPanel.tsx
  - src/features/agent/AgentPage.tsx
verification_command: npm run typecheck && npm test && npm run build
---

# Task: Komponen `ActivityHeatmapCard`, Sinkronisasi `AgentHistoryPanel`, & Assembly di `AgentPage`

## 1. Tujuan
Mengisi kontainer kiri bawah di halaman AI Agent (`AgentPage.tsx`) dengan komponen GitHub-style Activity Heatmap bertema terang gradasi sage green yang responsif via `ResizeObserver` (tanpa scrollbar horizontal, maks 52 minggu), dilengkapi filter sumber (`Semua | AGY | OpenCode | Haven`), tooltip breakdown 3 sumber, serta sinkronisasi klik sel tanggal dengan tabel `Riwayat task` (`AgentHistoryPanel`).

## 2. Referensi Konteks (Read-Only)
File berikut BOLEH dibaca oleh `worker-coder` dan `worker-tester` untuk mencocokkan signature, tipe data, dan pola kode eksisting, tetapi **DILARANG diedit**:
- `src/lib/activityHeatmap.ts` — `buildHeatmapGrid`, `taskRunMatchesDate`, `HeatmapCell`, `HeatmapLevel`.
- `src/lib/agentFormat.ts` — `formatCompactTokens`, `formatUsd`.
- `src/types/ipc.ts` — `ActivityHeatmapResponse`, `ActivitySourceFilter`.
- `src/features/agent/OpenCodeDailyChart.tsx` — pola header `Card compact`, `SectionHeader`, dan `SegmentedControl size="xs"`.
- `src/features/agent/AgyBurnRateChart.tsx` — pola `ResizeObserver` yang aman terhadap cleanup dan SSR/test (`typeof ResizeObserver === "undefined"`).
- `src/styles/index.css` — token warna tema terang Haven (`--color-cream`, `--color-sand`, `--color-sage-soft`, `--color-sage`, `--color-sage-strong`, `--color-forest`, `--color-forest-muted`).
- `src/components/ui/Tooltip.tsx` — komponen Tooltip Radix Haven (opsional jika ingin tooltip kaya; atau `<button title=...>` + tooltip ringan).

## 3. Spesifikasi Teknis (Per File di `allowed_files`)

### `src/features/agent/ActivityHeatmapCard.tsx`
Buat komponen baru `ActivityHeatmapCard` dengan props:
```ts
export function ActivityHeatmapCard({
  data,
  isLoading,
  isError = false,
  selectedDate,
  onSelectDate,
}: {
  data: ActivityHeatmapResponse | undefined;
  isLoading: boolean;
  isError?: boolean;
  selectedDate: string | null;
  onSelectDate: (date: string | null) => void;
})
```
Spesifikasi tampilan & interaksi:
1. **Header (`SectionHeader`):**
   - Kiri: judul `"Aktivitas Agent"` diikuti metadata ringkas `· {grid.activeDays} hari aktif` (tampil saat `data` tersedia).
   - Kanan: `SegmentedControl` (`size="xs"`, `aria-label="Filter sumber aktivitas"`) dengan 4 opsi:
     - `{ value: "all", label: "Semua" }`
     - `{ value: "agy", label: "AGY" }`
     - `{ value: "opencode", label: "OpenCode" }`
     - `{ value: "haven", label: "Haven" }`
2. **Responsif Lebar (`ResizeObserver`) — Tanpa Scrollbar Horizontal:**
   - Ukur lebar area grid (di luar label hari kiri ~24px) via `ResizeObserver`.
   - Ukuran sel tetap `12px` dengan gap `3px` (langkah kolom `15px`).
   - Hitung `visibleWeeks = Math.max(12, Math.min(52, Math.floor((availableWidth + 3) / 15)))` (default awal `26` sebelum pengukuran pertama).
   - Panggil `buildHeatmapGrid(data?.days ?? [], source, visibleWeeks)` — memotong dari sisi kanan tanpa memicu re-query backend.
3. **Skala Warna Tema Terang Gradasi Sage Green (Level 0–4):**
   - Level `0`: `bg-sand/55 border border-sand`
   - Level `1`: `bg-sage-soft/60 border border-sage-soft/80`
   - Level `2`: `bg-sage/85 border border-sage`
   - Level `3`: `bg-sage-strong/85 border border-sage-strong`
   - Level `4`: `bg-forest border border-forest`
   - Sel `inFuture`: tidak dapat diklik (`opacity-0 pointer-events-none` atau placeholder transparan agar alignment 7 baris rapi).
   - Sel terpilih (`cell.date === selectedDate`): beri highlight `ring-2 ring-forest ring-offset-1 ring-offset-cream`.
4. **Grid 7 Baris × Kolom Minggu:**
   - Baris atas: label bulan singkat (`monthLabels`) sejajar dengan `weekIndex`.
   - Kolom kiri: label hari `Sen` (baris 0), `Rab` (baris 2), `Jum` (baris 4) dengan ukuran `text-[10px] text-forest-muted`.
   - Setiap sel adalah `<button type="button">` dengan `aria-label` lengkap, `aria-pressed={isSelected}`, dan `title` (multi-baris) berisi:
     - Tanggal format lokal `id-ID` (mis. `13 Des 2026`)
     - `OpenCode: <pesan> pesan (<token> token)`
     - `Haven: <task> task`
     - `AGY: <step> step` (tambahkan `(estimasi kuota)` bila `cell.day.agyFallbackUsed` true)
   - Klik sel: jika `selectedDate === cell.date` panggil `onSelectDate(null)`, selain itu panggil `onSelectDate(cell.date)`.
5. **Footer Legenda & Status:**
   - Kiri: teks ringkas streak (`Streak {grid.currentStreak} hari`) atau info fallback bila `data?.agySource === "quota_fallback"` (`AGY: estimasi kuota`).
   - Kanan: legenda `Kurang` + 5 kotak swatch level 0–4 (`h-2.5 w-2.5 rounded-[2px]`) + `Banyak`.
6. **State Loading / Error:**
   - Loading awal (`isLoading && !data`): tampilkan pesan `"Memuat aktivitas…"`.
   - Error (`isError && !data`): tampilkan pesan `"Gagal memuat heatmap aktivitas."` dengan `text-danger`.

### `src/features/agent/AgentLogPanel.tsx`
Perbarui hanya `AgentHistoryPanel` (jangan ubah `AgentLogPanel`):
- Tambahkan props opsional:
  - `selectedDate?: string | null`
  - `onClearDate?: () => void`
- Saring `taskRuns` menggunakan `taskRunMatchesDate(row, selectedDate ?? null)` dari `../../lib/activityHeatmap`.
- Pada `SectionHeader title="Riwayat task"`, jika `selectedDate` terisi, tampilkan chip filter di slot `right`:
  - Menampilkan tanggal terpilih (mis. `Filter: {selectedDate}`) dan tombol reset `×` (`aria-label="Hapus filter tanggal"`, memanggil `onClearDate?.()`).
- Jika `selectedDate` terisi dan hasil filter kosong (tetapi `emptyMessage` null), tampilkan empty state yang jelas:
  `"Tidak ada task pada proyek ini di tanggal ${selectedDate}."`

### `src/features/agent/AgentPage.tsx`
- Import `ActivityHeatmapCard` dari `./ActivityHeatmapCard` dan `useAgentActivityHeatmapQuery` dari `./useAgentData`.
- Tambahkan state `const [selectedDate, setSelectedDate] = useState<string | null>(null);`.
- Panggil `const activityHeatmap = useAgentActivityHeatmapQuery();`.
- Pada `DriftColumn index={2}` (baris ke-3):
  - Ganti `<Card compact className="hidden h-full min-h-0 lg:block" />` dengan:
    ```tsx
    <ActivityHeatmapCard
      data={activityHeatmap.data}
      isLoading={activityHeatmap.isLoading}
      isError={activityHeatmap.isError}
      selectedDate={selectedDate}
      onSelectDate={setSelectedDate}
    />
    ```
  - Hapus import `Card` di `AgentPage.tsx` jika tidak lagi digunakan.
  - Teruskan `selectedDate={selectedDate}` dan `onClearDate={() => setSelectedDate(null)}` ke `<AgentHistoryPanel ... />`.

## 4. Batasan Ruang Lingkup (Out of Scope)
- Dilarang membuat, mengubah, atau menghapus file di luar `allowed_files`.
- Jangan ubah `AgentLogPanel`, `AgyBurnRateChart`, `OpenCodeDailyChart`, atau baris 1 & 2 di `AgentPage.tsx`.
- Jangan tambah dependensi npm baru.

## 5. Acceptance Criteria (Checklist Audit `worker-tester`)
- [ ] **AC-1:** `ActivityHeatmapCard.tsx` merender grid 7 baris × N minggu responsif via `ResizeObserver` tanpa scrollbar horizontal (maks 52 minggu), tema terang gradasi sage green level 0–4, filter `Semua | AGY | OpenCode | Haven`, tooltip breakdown 3 sumber, dan legenda.
- [ ] **AC-2:** `AgentHistoryPanel` mendukung filter `selectedDate` dengan chip tanggal + tombol reset di header serta pesan empty state yang jelas bila proyek aktif tidak memiliki task pada tanggal tersebut.
- [ ] **AC-3:** `AgentPage.tsx` mengganti placeholder kiri bawah dengan `ActivityHeatmapCard` (tampil di semua breakpoint) dan menyinkronkan `selectedDate` dengan `AgentHistoryPanel`.
- [ ] **AC-4:** Perintah `npm run typecheck && npm test && npm run build` lulus dengan exit code `0`.
