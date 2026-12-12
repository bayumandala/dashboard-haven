import { describe, expect, it } from "vitest";
import {
  buildMaskedSummaryPrompt,
  maskSensitiveText,
  unmaskSensitiveText,
} from "./piiMasker";

describe("maskSensitiveText", () => {
  it("menyamarkan keempat kategori: keyword, email, nominal, telepon", () => {
    const input =
      "Budi Santoso kirim ke budi@kantor.example soal Rp1.500.000, hubungi +62 812-3456-7890";
    const result = maskSensitiveText(input, ["Budi Santoso"]);

    expect(result.maskedText).toContain("[ENTITAS_1]");
    expect(result.maskedText).toContain("[EMAIL_1]");
    expect(result.maskedText).toContain("[NOMINAL_1]");
    expect(result.maskedText).toContain("[TELP_1]");
    expect(result.maskedText).not.toContain("Budi Santoso");
    expect(result.maskedText).not.toContain("budi@kantor.example");
    expect(result.maskedText).not.toContain("1.500.000");
    expect(result.maskedText).not.toContain("812-3456-7890");
    expect(result.stats).toEqual({ emails: 1, phones: 1, amounts: 1, keywords: 1 });
  });

  it("token duplikat konsisten untuk nilai yang sama", () => {
    const input =
      "budi@kantor.example dan budi@kantor.example; 0812 3456 7890 / 0812 3456 7890; Rp500.000 lalu Rp500.000";
    const result = maskSensitiveText(input, []);

    expect(result.maskedText).toContain("[EMAIL_1] dan [EMAIL_1]");
    expect(result.maskedText).toContain("[TELP_1] / [TELP_1]");
    expect(result.maskedText).toContain("[NOMINAL_1] lalu [NOMINAL_1]");
    expect(Object.keys(result.replacements)).toHaveLength(3);
    expect(result.stats.emails).toBe(2);
    expect(result.stats.phones).toBe(2);
    expect(result.stats.amounts).toBe(2);
  });

  it("prioritas keyword terpanjang dan case-insensitive", () => {
    const input = "budi santoso datang pagi ini, Santoso menyusul kemudian";
    const result = maskSensitiveText(input, ["Santoso", "Budi Santoso"]);

    expect(result.maskedText).toContain("[ENTITAS_1] datang");
    expect(result.maskedText).toContain("[ENTITAS_2] menyusul");
    expect(result.maskedText).not.toContain("santoso");
    expect(result.replacements["[ENTITAS_1]"]?.toLowerCase()).toBe("budi santoso");
    expect(result.stats.keywords).toBe(2);
  });

  it("tidak menyamarkan keyword di dalam kata lain (word boundary)", () => {
    const result = maskSensitiveText("Budiman datang, Budi juga datang", ["Budi"]);

    expect(result.maskedText).toContain("Budiman");
    expect(result.maskedText).toContain("[ENTITAS_1] juga");
    expect(result.stats.keywords).toBe(1);
  });

  it("menyamarkan berbagai format nominal", () => {
    const input =
      "Rp 2.500.000, USD 1,500, $750, anggaran 250 juta, 2,5 miliar, 500 ribu, total 1.500.000, total lain 1,500,000";
    const result = maskSensitiveText(input, []);

    expect(result.stats.amounts).toBe(8);
    expect(result.maskedText).not.toContain("2.500.000");
    expect(result.maskedText).not.toContain("250 juta");
    expect(result.maskedText).not.toContain("1,500,000");
    expect(Object.keys(result.replacements)).toHaveLength(8);
  });

  it("menyamarkan berbagai format telepon", () => {
    const input =
      "telepon +62 812-3456-7890, HP 081234567890, kantor +1 (415) 555-0132";
    const result = maskSensitiveText(input, []);

    expect(result.stats.phones).toBe(3);
    expect(result.maskedText).not.toContain("812-3456-7890");
    expect(result.maskedText).not.toContain("081234567890");
    expect(result.maskedText).not.toContain("555-0132");
  });

  it("round-trip mask -> unmask mengembalikan teks asli persis", () => {
    const input =
      "PT Maju kirim invoice Rp1.500.000 ke budi@kantor.example, hubungi 0812 3456 7890 sebelum 12.12.2026. Tolong teruskan ke budi@kantor.example.";
    const result = maskSensitiveText(input, ["PT Maju"]);

    expect(unmaskSensitiveText(result.maskedText, result.replacements)).toBe(input);
  });

  it("input kosong dan tanpa keyword tidak error", () => {
    expect(maskSensitiveText("", []).maskedText).toBe("");
    expect(maskSensitiveText("Halo apa kabar", ["", "  "]).maskedText).toBe("Halo apa kabar");
  });
});

describe("unmaskSensitiveText", () => {
  it("mengganti semua jenis token dan membiarkan token tak dikenal", () => {
    const out = unmaskSensitiveText(
      "[EMAIL_1] [TELP_1] [NOMINAL_1] [ENTITAS_1] [EMAIL_99]",
      {
        "[EMAIL_1]": "a@b.example",
        "[TELP_1]": "081200000000",
        "[NOMINAL_1]": "Rp500.000",
        "[ENTITAS_1]": "PT Maju",
      },
    );

    expect(out).toBe("a@b.example 081200000000 Rp500.000 PT Maju [EMAIL_99]");
  });
});

describe("buildMaskedSummaryPrompt", () => {
  it("tidak lagi mengandung nilai sensitif mentah dan meminta token dipertahankan", () => {
    const { prompt, mask } = buildMaskedSummaryPrompt({
      senderName: "Budi Santoso <budi@kantor.example>",
      subject: "Invoice Rp1.500.000 untuk PT Maju",
      body: "Mohon transfer Rp1.500.000 ke budi@kantor.example atau hubungi 0812 3456 7890. Terima kasih, Budi Santoso.",
      customKeywords: ["PT Maju", "Budi Santoso"],
    });

    expect(prompt).not.toContain("budi@kantor.example");
    expect(prompt).not.toContain("0812 3456 7890");
    expect(prompt).not.toContain("1.500.000");
    expect(prompt).not.toContain("Budi Santoso");
    expect(prompt).not.toContain("PT Maju");
    expect(prompt).toContain("[EMAIL_1]");
    expect(prompt).toContain("seluruh riwayat thread");
    expect(prompt).toContain("email terakhir");
    expect(prompt).toContain("[Email Terakhir]");
    expect(prompt).toContain("Inti");
    expect(prompt).toContain("Aksi:");
    expect(prompt).toContain("Baris 1");
    expect(prompt).toContain("Tenggat:");
    expect(prompt).toContain("Pertahankan persis token samaran yang sudah ada di teks");
    expect(prompt).toContain("jangan pernah membuat placeholder baru sendiri");
    // Instruksi tidak boleh memancing placeholder dengan contoh token kurung siku.
    const instruction = prompt.slice(0, prompt.indexOf(mask.maskedText));
    expect(instruction).not.toContain("[ENTITAS_1]");
    expect(instruction).not.toContain("[EMAIL_1]");
    expect(prompt).toContain("Contoh output ideal:");
    expect(prompt).toContain(
      "Rapat koordinasi proyek dijadwalkan ulang ke Kamis karena ruangan belum tersedia, tanpa perubahan agenda.\n" +
        "Aksi: Budi mengonfirmasi kehadiran peserta sebelum rapat.\n" +
        "Tenggat: Kamis pukul 10.00.",
    );
    // Round-trip pada teks ter-samarkan (bukan instruksi prompt) tetap akurat.
    expect(unmaskSensitiveText(mask.maskedText, mask.replacements)).toContain(
      "budi@kantor.example",
    );
  });

  it("tanpa token samaran: nama ditulis apa adanya tanpa contoh placeholder", () => {
    const { prompt, mask } = buildMaskedSummaryPrompt({
      senderName: "Sari",
      subject: "Catatan rapat",
      body: "Rapat di Semarang membahas jadwal liputan lapangan minggu depan.",
      customKeywords: [],
    });

    expect(Object.keys(mask.replacements)).toHaveLength(0);
    expect(prompt).toContain("apa adanya tanpa menyamarkan");
    expect(prompt).not.toContain("[ENTITAS_1]");
    expect(prompt).not.toContain("placeholder baru sendiri");
    expect(prompt).toContain("Contoh output ideal:");
  });
});
