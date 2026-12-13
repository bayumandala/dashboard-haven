---
task_id: T36
title: "Perbaikan M3: close DB sebelum restore Windows, cache Analytics, padding tab M3, dan minor UI"
depends_on: ["T35"]
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/db/client.ts"
  - "src/features/sync/backupService.ts"
  - "src/app/queryClient.ts"
  - "src/app/AppShell.tsx"
  - "src/features/tasks/TasksPage.tsx"
  - "src/features/habits/HabitsPage.tsx"
  - "src/features/calendar/CalendarPage.tsx"
verification_command: "npm run typecheck && npm run test"
---

## 1. Tujuan Mikro
Menutup 1 temuan major (file lock Windows saat 1-Click Restore SQLite) dan 4 temuan minor hasil audit Milestone 3 (cache invalidation Analytics, padding luar tab M3, isolasi Inbox Triage, grup kosong & token warna Habits, serta label screen-reader mode Minggu di Calendar).

## 2. Konteks & Referensi (Read-Only)
- `src/db/client.ts` — singleton `dbInstance` (`@tauri-apps/plugin-sql`) yang perlu ditutup sebelum file DB ditimpa di Windows.
- `src/lib/monthGrid.ts` — `WEEKDAY_LABELS_ID` berawal dari Minggu (`"Min"`), sedangkan `weekStartOf` di `CalendarPage.tsx` berawal dari Senin.
- `DESIGN.md` — gunakan kelas token `bg-sage-strong`, bukan hex inline.

## 3. Instruksi Implementasi Detail
1. **Fix Major — Close DB sebelum Restore (`src/db/client.ts`, `src/features/sync/backupService.ts`):**
   - Di `src/db/client.ts`, tambahkan `export async function closeDb(): Promise<void>` yang memanggil `await dbInstance.close()` (jika ada) lalu menyetel `dbInstance = null`.
   - Di `src/features/sync/backupService.ts`, pada `restoreDatabase(sourcePath)`: panggil `await closeDb()` sebelum `invoke<string>("restore_database", { sourcePath })`. Bungkus dalam `try/catch`; jika `invoke` gagal, panggil `await initDb()` agar koneksi DB pulih kembali lalu lempar ulang error-nya.
2. **Fix Cache Analytics (`src/app/queryClient.ts`):**
   - Tambahkan `["analytics"]` ke `invalidate.tasks()`, `invalidate.habits()`, dan `invalidate.reviews()`.
3. **Fix Padding Luar Tab M3 (`src/app/AppShell.tsx`):**
   - Pada `<DriftColumn key={activeTab}>` untuk tab selain `home`, tambahkan `className="mx-auto w-full max-w-[1440px] p-4 sm:p-6"` agar konten tidak menempel ke tepi jendela.
4. **Fix Inbox Triage (`src/features/tasks/TasksPage.tsx`):**
   - Ambil data Inbox Triage dengan query terpisah `useAllTasks({ status: "open", priority: "Inbox" })` agar kotak Inbox Triage tetap tampil meskipun filter tabel utama diubah.
5. **Fix Grup Kosong & Token Warna (`src/features/habits/HabitsPage.tsx`):**
   - Di loop `ROUTINES.map`, lewati grup yang kosong (`if (group.length === 0) return null;`).
   - Ganti `style={{ width: \`${pct}%\`, backgroundColor: "#4e6f4c" }}` menjadi `className="h-full rounded-full bg-sage-strong"` dengan `style={{ width: \`${pct}%\` }}`.
6. **Fix Label Hari Mode Minggu (`src/features/calendar/CalendarPage.tsx`):**
   - Di mode Minggu, iterasi langsung atas `weekDays` (bukan `WEEKDAY_LABELS_ID`) dan gunakan `formatLongId(date)` untuk `sr-only` atau hapus `<span className="sr-only">{label}</span>` karena `aria-label={formatLongId(date)}` sudah terpasang di container sel.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] `closeDb()` dipanggil sebelum `restore_database` dan `initDb()` dipulihkan bila restore gagal.
- [ ] Perubahan task/habit/review otomatis meng-invalidate query `["analytics"]`.
- [ ] Semua tab M3 memiliki padding luar yang rapi di desktop & layar sempit.
- [ ] Inbox Triage tetap tampil saat filter tabel diubah; grup habit kosong disembunyikan & tanpa hex inline; mode Minggu Calendar tidak salah indeks hari.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `npm run typecheck && npm run test` berjalan dengan exit code `0`.