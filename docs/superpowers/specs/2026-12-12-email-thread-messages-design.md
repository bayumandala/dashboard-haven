# Email Terpisah Per Pesan — Tanpa Pengelompokan Thread (Opsi 1)

Tanggal: 2026-12-12
Status: dipilih pengguna, menggantikan desain jalur 2 sebelumnya

## Keputusan

Setiap email menjadi kartu digest tersendiri. Pengelompokan berdasarkan
`conversationId` dimatikan agar pesan-pesan dalam satu percakapan Outlook
tetap terpisah dan masing-masing dapat dilihat, diarsipkan, dijadikan
tugas, dikaitkan ke proyek, dan diringkas AI secara terpisah.

## Perubahan

- `buildEmailDigests` (`src/lib/emailDigest.ts`): kunci pengelompokan
  selalu `entryId`, sehingga setiap grup berisi satu email dan
  `threadCount` selalu 1. Klasifikasi, cuplikan ekstraktif, dan
  `cleanedBody` per kartu berasal dari email itu sendiri
  (`cleanBodyForAi` tetap mempertahankan riwayat kutipan di badan pesan
  Outlook tersebut untuk konteks AI). Fungsi penggabung thread
  `buildThreadCleanedBody` dihapus karena tidak ada lagi grup multi-pesan.
- `upsertDigests` (`src/db/repos/emailRepo.ts`): cabang yang memperbarui
  baris lama pada `conversation_id` yang sama dihapus. Pencocokan hanya
  berdasarkan `entry_id`, sehingga sinkronisasi tidak lagi menggabungkan
  pesan-pesan terpisah ke satu baris. Baris hasil pengelompokan lama
  diperbarui pada entry yang cocok (ai_summary dan triage pengguna tetap
  utuh) dan `thread_count` menjadi 1; pesan lain dalam thread yang sama
  masuk sebagai baris baru.
- UI tidak berubah: lencana "N pesan" hanya tampil bila
  `threadCount > 1`, sehingga data baru tidak menampilkannya.

## Verifikasi

- Unit test grouping di `emailDigest.test.ts` diperbarui: tiga email
  se-conversationId menghasilkan tiga digest terurut `receivedAt` DESC,
  masing-masing `threadCount` 1.
- `npm run typecheck`, `npm test`, `npm run build` harus lolos.
- Uji integrasi SQL terhadap database Tauri asli tidak tersedia di vitest;
  alur sinkronisasi nyata diverifikasi manual di aplikasi.
