import { describe, expect, it } from "vitest";
import {
  formatEdited,
  formatNoteDate,
  noteEditorMinHeight,
  noteTitle,
  upsertQuickNote,
  type QuickNote,
} from "./quickNotes";

const at = (h: number, m: number): string => new Date(2026, 11, 12, h, m).toISOString();

const note = (id: string, body: string, updatedAt: string): QuickNote => ({
  id,
  body,
  createdAt: updatedAt,
  updatedAt,
});

describe("quickNotes", () => {
  it("noteTitle memakai baris pertama non-kosong", () => {
    expect(noteTitle("Judul\nisi bawah")).toBe("Judul");
    expect(noteTitle("\n  Judul kedua  \nisi")).toBe("Judul kedua");
    expect(noteTitle("  \n ")).toBe("Tanpa judul");
  });

  it("formatNoteDate menghasilkan dd/mm - hh:mm", () => {
    expect(formatNoteDate(at(7, 5))).toBe("12/12 - 07:05");
    expect(formatNoteDate("tidak-valid")).toBe("");
  });

  it("formatEdited menghasilkan tanggal panjang singkat", () => {
    expect(formatEdited(at(17, 33))).toBe("12 Des 2026, 17:33");
    expect(formatEdited("")).toBe("");
  });

  it("noteEditorMinHeight minimal 1:1 dan tidak mengecilkan kartu yang sudah lebih tinggi", () => {
    expect(noteEditorMinHeight(320, 180)).toBe(320);
    expect(noteEditorMinHeight(320, 420)).toBe(420);
    expect(noteEditorMinHeight(320, 320)).toBe(320);
  });

  it("upsertQuickNote menyisipkan dan mengganti berdasarkan id", () => {
    const list = upsertQuickNote([], note("a", "Satu", at(9, 0)));
    expect(list.map((n) => n.id)).toEqual(["a"]);
    const changed = upsertQuickNote(list, note("a", "Satu revisi", at(10, 0)));
    expect(changed).toHaveLength(1);
    expect(changed[0].body).toBe("Satu revisi");
  });

  it("upsertQuickNote mengurutkan terbaru dulu dan menghapus body kosong", () => {
    let list = upsertQuickNote([], note("a", "Lama", at(9, 0)));
    list = upsertQuickNote(list, note("b", "Baru", at(11, 0)));
    expect(list.map((n) => n.id)).toEqual(["b", "a"]);
    list = upsertQuickNote(list, note("b", "   ", at(12, 0)));
    expect(list.map((n) => n.id)).toEqual(["a"]);
  });
});
