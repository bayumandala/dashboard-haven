export interface QuickNote {
  id: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

const MONTHS_ID = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

const pad2 = (n: number): string => String(n).padStart(2, "0");

export function noteTitle(body: string): string {
  const first = body.split("\n").find((line) => line.trim() !== "");
  return first?.trim() ?? "Tanpa judul";
}

/** Tanggal singkat untuk 1 baris list: dd/mm - hh:mm (waktu lokal). */
export function formatNoteDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)} - ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** Tanggal footer editor: 12 Des 2026, 17:33 (waktu lokal). */
export function formatEdited(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getDate()} ${MONTHS_ID[d.getMonth()]} ${d.getFullYear()}, ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** Tinggi minimum editor catatan: rasio 1:1 terhadap lebar; tidak mengecilkan kartu yang sebelum dibuka sudah lebih tinggi dari lebarnya. */
export function noteEditorMinHeight(width: number, previousHeight: number): number {
  return Math.max(width, previousHeight);
}

/** Simpan note ke list (urut updatedAt terbaru dulu). Body kosong = hapus dari list. */
export function upsertQuickNote(list: QuickNote[], note: QuickNote): QuickNote[] {
  if (note.body.trim() === "") {
    return list.filter((n) => n.id !== note.id);
  }
  return [...list.filter((n) => n.id !== note.id), note].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
}
