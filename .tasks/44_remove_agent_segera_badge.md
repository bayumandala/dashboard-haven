---
task_id: T44_remove_agent_segera_badge
worker_sequence:
  - worker-coder
  - worker-tester
max_retries: 2
allowed_files:
  - src/app/tabs.ts
verification_command: npm run typecheck
---

# Task: Hilangkan Badge "Segera" di Tab AI Agent

## 1. Tujuan
Menghilangkan tulisan/badge "Segera" yang tampil di sebelah judul tab `AI Agent` pada navigasi (desktop & mobile) dengan menandai tab `agent` sebagai `ready: true`.

## 2. Referensi Konteks (Read-Only)
File berikut BOLEH dibaca oleh `worker-coder` dan `worker-tester` untuk mencocokkan struktur dan penggunaan `ready`, tetapi **DILARANG diedit**:
- `src/components/layout/TabNav.tsx` — baris 146–150 (mobile menu) dan baris 206–210 (desktop tablist) yang merender badge `Segera` ketika `!tab.ready`.

## 3. Spesifikasi Teknis (Per File di `allowed_files`)

### `src/app/tabs.ts`
- Pada array `TABS`, ubah entri dengan `id: "agent"` (baris 26):
  - Sebelum:
    ```ts
    { id: "agent", label: "AI Agent", milestone: "M3", load: () => import("../features/agent/AgentPage") },
    ```
  - Sesudah:
    ```ts
    { id: "agent", label: "AI Agent", milestone: "M3", ready: true, load: () => import("../features/agent/AgentPage") },
    ```
- Jangan ubah properti `id`, `label`, `milestone`, `load`, urutan tab, atau entri tab lainnya.

## 4. Batasan Ruang Lingkup (Out of Scope)
- Dilarang membuat, mengubah, atau menghapus file di luar `allowed_files` (termasuk `src/components/layout/TabNav.tsx` dan `src/features/agent/AgentPage.tsx`).
- Dilarang menghapus properti opsional `ready?: boolean` dari interface `TabDef`.
- Dilarang melakukan refactor atau memformat ulang baris kode yang tidak terkait Bagian 3.

## 5. Acceptance Criteria (Checklist Audit `worker-tester`)
Setiap item di bawah ini wajib diverifikasi satu per satu oleh `worker-tester` ke dalam field `criteria_check`:
- [ ] **AC-1:** Entri `id: "agent"` pada `TABS` di `src/app/tabs.ts` memiliki `ready: true`, sehingga `TabNav.tsx` tidak lagi merender badge `Segera` untuk tab `AI Agent` pada tampilan desktop maupun mobile.
- [ ] **AC-2:** Tidak ada perubahan pada entri tab lain, tipe `TabDef`, maupun file di luar `src/app/tabs.ts`.
- [ ] **AC-3:** Perintah `verification_command` (`npm run typecheck`) lulus dengan exit code `0`.
