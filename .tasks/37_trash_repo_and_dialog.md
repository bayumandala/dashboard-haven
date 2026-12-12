---
task_id: T37
title: "Tambahkan query listDeleted, restore, dan permanentDelete di repo serta komponen generik TrashDialog"
depends_on: ["T36"]
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - "src/db/repos/tasksRepo.ts"
  - "src/db/repos/projectsRepo.ts"
  - "src/db/repos/skillLogsRepo.ts"
  - "src/db/repos/eventsRepo.ts"
  - "src/components/ui/TrashDialog.tsx"
verification_command: "npm run typecheck && npm run test"
---

## 1. Tujuan Mikro
Menyediakan fungsi SQLite `listDeleted*`, `restore*` (jika belum ada), dan `permanentDelete*` untuk 4 entitas (`tasks`, `projects`, `skill_logs`, event lokal `calendar_events_cache`), serta membangun komponen generik `TrashDialog` untuk dipakai di bagian bawah tiap tab.

## 2. Konteks & Referensi (Read-Only)
- `src/components/ui/Dialog.tsx` — gunakan `Dialog`, `Button`, `EmptyState`, dan ikon `Trash2`, `RotateCcw` dari `lucide-react`.
- `src/db/migrations/001_init.sql` — seluruh 4 tabel memiliki kolom `deleted_at` dan `updated_at`.
- `DESIGN.md` — patuhi palet Warm Organic Minimalism (`cream`, `sand`, `forest`, `forest-muted`, `danger`).

## 3. Instruksi Implementasi Detail
1. Di `src/db/repos/tasksRepo.ts`:
   - Tambahkan `listDeletedTasks(): Promise<(TaskWithProject & { deletedAt: IsoDateTime })[]>` (`WHERE t.deleted_at IS NOT NULL ORDER BY t.deleted_at DESC`).
   - Pastikan `restoreTask(id: ID)` tersedia (`SET deleted_at = NULL, updated_at = $2 WHERE id = $1`).
   - Tambahkan `permanentDeleteTask(id: ID): Promise<void>` (`DELETE FROM tasks WHERE id = $1 AND deleted_at IS NOT NULL`).
2. Di `src/db/repos/projectsRepo.ts`:
   - Tambahkan `listDeletedProjects(): Promise<(Project & { deletedAt: IsoDateTime })[]>` (`WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC`).
   - Pastikan `restoreProject(id: ID)` tersedia.
   - Tambahkan `permanentDeleteProject(id: ID): Promise<void>` (`DELETE FROM projects WHERE id = $1 AND deleted_at IS NOT NULL`).
3. Di `src/db/repos/skillLogsRepo.ts`:
   - Tambahkan `listDeletedSkillLogs(): Promise<(SkillLog & { deletedAt: IsoDateTime })[]>`, `restoreSkillLog(id: ID): Promise<void>`, dan `permanentDeleteSkillLog(id: ID): Promise<void>`.
4. Di `src/db/repos/eventsRepo.ts`:
   - Tambahkan `listDeletedLocalEvents(): Promise<(CalendarEvent & { deletedAt: IsoDateTime })[]>` (`WHERE source = 'local' AND deleted_at IS NOT NULL ORDER BY deleted_at DESC`), `restoreLocalEvent(id: ID): Promise<void>`, dan `permanentDeleteLocalEvent(id: ID): Promise<void>`.
5. Buat `src/components/ui/TrashDialog.tsx` dengan props generik:
   - `label` (mis. `"Sampah Tugas"`), `description`, `items: Array<{ id: string; title: string; meta?: string; deletedAt: string }>`, `isPending?: boolean`, `onRestore: (id: string) => void`, `onPermanentDelete?: (id: string) => void`, `busy?: boolean`.
   - Render sebuah footer trigger ramping di posisi pemanggil berupa tombol `Button variant="ghost"` dengan ikon `Trash2`, teks `label`, dan badge jumlah item jika `items.length > 0`.
   - Saat diklik, buka `<Dialog>` menampilkan daftar item (judul, `meta`, tanggal hapus lokal) dengan tombol `Pulihkan` (`RotateCcw`) dan tombol `Hapus Permanen` (dengan konfirmasi `window.confirm` atau dialog ringan sebelum eksekusi). Jika kosong, tampilkan `EmptyState` ringkas.

## 4. Kriteria Selesai (Acceptance Criteria)
- [ ] Keempat repo memiliki fungsi `listDeleted*`, `restore*`, dan `permanentDelete*` yang aman (parameterized SQL).
- [ ] `TrashDialog` dapat digunakan ulang lintas tab dengan tampilan sesuai `DESIGN.md`.
- [ ] Tidak ada file yang diubah di luar `allowed_files`.
- [ ] `npm run typecheck && npm run test` berjalan dengan exit code `0`.