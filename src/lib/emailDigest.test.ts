import { describe, expect, it } from "vitest";
import type { RawEmail } from "../types/integrations";
import {
  buildEmailDigests,
  cleanBodyForAi,
  classifyEmail,
  extractSummary,
  stripCorporateNoise,
} from "./emailDigest";

function raw(overrides: Partial<RawEmail> = {}): RawEmail {
  return {
    entryId: "entry-1",
    conversationId: "conv-1",
    messageClass: "IPM.Note",
    senderName: "Budi Santoso",
    senderEmail: "budi@kantor.example",
    subject: "Laporan Mingguan",
    receivedAt: "2026-12-12T01:00:00.000Z",
    to: "me@kantor.example",
    cc: "",
    importance: 1,
    flagStatus: 0,
    hasCalendarAttachment: false,
    bodyText: "Berikut laporan minggu ini untuk diketahui.",
    ...overrides,
  };
}

describe("stripCorporateNoise", () => {
  it("memotong blok Original Message dan signature", () => {
    const body = [
      "Mohon review laporan sebelum Jumat.",
      "",
      "-----Original Message-----",
      "From: Budi",
      "Sent: Senin",
      "Pesan lama yang harus hilang.",
    ].join("\n");
    const cleaned = stripCorporateNoise(body);
    expect(cleaned).toContain("Mohon review laporan sebelum Jumat.");
    expect(cleaned).not.toContain("Pesan lama");
    expect(cleaned).not.toContain("Original Message");
  });

  it("memotong header kutipan From/Sent dan garis > (EN & ID)", () => {
    const en = stripCorporateNoise(
      "Isi balasan terbaru.\n\nFrom: Budi <budi@kantor.example>\nSent: Monday\nTo: Me\nSubject: Re: Hal ini\n\n> kutipan lama\n> baris kedua",
    );
    expect(en).toContain("Isi balasan terbaru.");
    expect(en).not.toContain("kutipan lama");
    expect(en).not.toContain("Subject: Re:");

    const id = stripCorporateNoise(
      "Setuju, lanjutkan.\n\nDari: Budi\nTerkirim: Senin\nKepada: Saya\nSubjek: Re: Hal ini\n\nIsi lama.",
    );
    expect(id).toContain("Setuju, lanjutkan.");
    expect(id).not.toContain("Isi lama.");
    expect(id).not.toContain("Terkirim:");
  });

  it("menghapus signature dan disclaimer EN", () => {
    const body = [
      "Dokumen final sudah diunggah ke folder bersama.",
      "",
      "Best regards,",
      "Budi Santoso",
      "Staff IT | PT Maju Bersama",
      "CONFIDENTIALITY NOTICE: This email is confidential and intended solely for the recipient.",
      "Please delete if you received it in error.",
    ].join("\n");
    const cleaned = stripCorporateNoise(body);
    expect(cleaned).toContain("Dokumen final sudah diunggah");
    expect(cleaned).not.toContain("Staff IT");
    expect(cleaned).not.toContain("CONFIDENTIALITY NOTICE");
    expect(cleaned).not.toContain("Budi Santoso");
  });

  it("menghapus signature dan disclaimer ID", () => {
    const body = [
      "Rapat dipindah ke pukul 10.00 di ruang A.",
      "",
      "Terima kasih,",
      "Siti Rahayu",
      "Manager Operasional | PT Sejahtera",
      "Pemberitahuan Kerahasiaan: Pesan ini bersifat rahasia dan hanya untuk penerima yang dimaksud.",
    ].join("\n");
    const cleaned = stripCorporateNoise(body);
    expect(cleaned).toContain("Rapat dipindah");
    expect(cleaned).not.toContain("Manager Operasional");
    expect(cleaned).not.toContain("Pemberitahuan Kerahasiaan");
  });

  it("menghapus salam pembuka ID/EN di awal body", () => {
    expect(stripCorporateNoise("Dear Budi,\n\nMohon kirim file-nya hari ini.")).not.toContain(
      "Dear Budi",
    );
    expect(stripCorporateNoise("Halo semuanya,\nMohon kirim file-nya hari ini.")).toContain(
      "Mohon kirim",
    );
    expect(stripCorporateNoise("Dear Budi, mohon kirim file-nya hari ini.")).toBe(
      "mohon kirim file-nya hari ini.",
    );
  });
});

describe("cleanBodyForAi", () => {
  it("menghapus signature/disclaimer tanpa memotong riwayat reply", () => {
    const body = [
      "Mohon review laporan final.",
      "",
      "Best regards,",
      "Budi Santoso",
      "Staff IT | PT Maju Bersama",
      "",
      "-----Original Message-----",
      "From: Siti <siti@kantor.example>",
      "Sent: Senin",
      "> kutipan lama tetap terbaca sebagai konteks.",
      "",
      "CONFIDENTIALITY NOTICE: pesan ini rahasia.",
      "Baris lanjutan disclaimer harus hilang.",
    ].join("\n");
    const cleaned = cleanBodyForAi(body);
    expect(cleaned).toContain("Mohon review laporan final.");
    expect(cleaned).toContain("Original Message");
    expect(cleaned).toContain("From: Siti");
    expect(cleaned).toContain("kutipan lama tetap terbaca");
    expect(cleaned).not.toContain("Staff IT");
    expect(cleaned).not.toContain("Budi Santoso");
    expect(cleaned).not.toContain("CONFIDENTIALITY NOTICE");
    expect(cleaned).not.toContain("Baris lanjutan disclaimer");
  });
});

describe("classifyEmail", () => {
  it("Schedule dari MessageClass meeting dan lampiran kalender", () => {
    expect(
      classifyEmail(raw({ messageClass: "IPM.Schedule.Meeting.Request" }), "Isi rapat."),
    ).toBe("Schedule");
    expect(classifyEmail(raw({ hasCalendarAttachment: true }), "Isi rapat.")).toBe("Schedule");
  });

  it("Action dari frasa permintaan, To langsung, flag, importance, dan tanda tanya", () => {
    expect(
      classifyEmail(raw(), "Mohon review dokumen ini paling lambat Jumat.", "me@kantor.example"),
    ).toBe("Action");
    expect(
      classifyEmail(raw({ to: "team@kantor.example" }), "Please confirm availability.", "me@kantor.example"),
    ).toBe("Action");
    expect(classifyEmail(raw({ flagStatus: 2 }), "Catatan singkat.", "me@kantor.example")).toBe(
      "Action",
    );
    expect(
      classifyEmail(raw({ importance: 2 }), "Bisa dibantu hari ini?", "me@kantor.example"),
    ).toBe("Action");
  });

  it("FYI untuk email informasional di CC tanpa sinyal aksi", () => {
    expect(
      classifyEmail(
        raw({ to: "team@kantor.example", cc: "me@kantor.example" }),
        "Berikut notulen rapat kemarin untuk diketahui bersama.",
        "me@kantor.example",
      ),
    ).toBe("FYI");
  });
});

describe("extractSummary", () => {
  it("mengambil kalimat inti verbatim tanpa basa-basi pembuka/penutup", () => {
    const summary = extractSummary(
      "Selamat pagi. Mohon review laporan paling lambat Jumat pukul 15.00. Terima kasih atas perhatiannya.",
      "Laporan",
    );
    expect(summary).toContain("Mohon review laporan paling lambat Jumat pukul 15.00.");
    expect(summary).not.toContain("Selamat pagi");
    expect(summary).not.toContain("Terima kasih atas perhatiannya");
  });

  it("memilih kalimat berangka/tenggat dibanding kalimat umum", () => {
    const summary = extractSummary(
      "Kami sudah menyiapkan beberapa opsi untuk dibahas bersama dalam pertemuan berikutnya. Anggaran yang disetujui sebesar 250 juta dan keputusan final diambil Kamis ini.",
      "Anggaran",
    );
    expect(summary).toContain("250 juta");
  });

  it("fallback ke subject saat body kosong", () => {
    expect(extractSummary("", "Judul Penting Sekali")).toBe("Judul Penting Sekali");
    expect(extractSummary("   \n  ", "Judul Penting Sekali")).toBe("Judul Penting Sekali");
  });

  it("tidak melebihi sekitar 280 karakter", () => {
    const longSentence = `Mohon segera kirimkan ${"laporan lengkap beserta lampiran pendukungnya ".repeat(10)}sebelum tenggat.`;
    const summary = extractSummary(longSentence, "Panjang");
    expect(summary.length).toBeLessThanOrEqual(280);
  });
});

describe("buildEmailDigests", () => {
  it("memisahkan tiap email menjadi digest tersendiri walau conversationId sama", () => {
    const digests = buildEmailDigests([
      raw({
        entryId: "e-old",
        receivedAt: "2026-12-12T01:00:00.000Z",
        subject: "Re: Laporan",
        bodyText: "Versi lama.",
      }),
      raw({
        entryId: "e-new",
        receivedAt: "2026-12-12T03:00:00.000Z",
        subject: "Re: Laporan (final)",
        bodyText: "Mohon review versi final ini paling lambat Jumat.",
      }),
      raw({
        entryId: "e-mid",
        receivedAt: "2026-12-12T02:00:00.000Z",
        subject: "Re: Laporan",
        bodyText: "Versi tengah.",
      }),
    ]);

    expect(digests).toHaveLength(3);
    expect(digests.map((d) => d.entryId)).toEqual(["e-new", "e-mid", "e-old"]);
    expect(digests.every((d) => d.threadCount === 1)).toBe(true);
    expect(digests[0]?.subject).toBe("Re: Laporan (final)");
    expect(digests[0]?.category).toBe("Action");
    expect(digests[0]?.extractiveSummary).toContain("Mohon review versi final");
  });

  it("fallback ke entryId saat conversationId null dan mengurutkan receivedAt DESC", () => {
    const digests = buildEmailDigests([
      raw({ entryId: "e1", conversationId: null, receivedAt: "2026-12-11T01:00:00.000Z" }),
      raw({ entryId: "e2", conversationId: null, receivedAt: "2026-12-12T01:00:00.000Z" }),
    ]);
    expect(digests).toHaveLength(2);
    expect(digests.map((d) => d.entryId)).toEqual(["e2", "e1"]);
    expect(digests[0]?.threadCount).toBe(1);
  });

  it("membersihkan noise sebelum klasifikasi dan ringkasan", () => {
    const digests = buildEmailDigests([
      raw({
        bodyText: [
          "Dear Team,",
          "Please confirm the schedule by tomorrow.",
          "",
          "Best regards,",
          "Budi Santoso",
          "CONFIDENTIALITY NOTICE: confidential.",
        ].join("\n"),
      }),
    ]);
    expect(digests[0]?.cleanedBody).toContain("Please confirm the schedule");
    expect(digests[0]?.cleanedBody).not.toContain("CONFIDENTIALITY NOTICE");
    expect(digests[0]?.category).toBe("Action");
  });

  it("tiap digest terpisah: cleanedBody dan Lapis 1 hanya dari emailnya sendiri", () => {
    const digests = buildEmailDigests([
      raw({
        entryId: "e-new",
        receivedAt: "2026-12-12T03:00:00.000Z",
        subject: "Re: Laporan (final)",
        bodyText: "Berikut notulen rapat final untuk diketahui bersama.",
      }),
      raw({
        entryId: "e-old",
        receivedAt: "2026-12-12T01:00:00.000Z",
        subject: "Re: Laporan",
        bodyText: "Mohon review versi awal paling lambat Jumat.\n\nBest regards,\nBudi Santoso\nStaff IT",
      }),
      raw({
        entryId: "e-mid",
        receivedAt: "2026-12-12T02:00:00.000Z",
        subject: "Re: Laporan",
        bodyText: "Versi tengah sudah diperbaiki sesuai masukan.",
      }),
    ]);

    expect(digests).toHaveLength(3);
    const cleanedBody = digests[0]?.cleanedBody ?? "";
    expect(cleanedBody).toContain("Berikut notulen rapat final");
    expect(cleanedBody).not.toContain("[Konteks Sebelumnya]");
    expect(cleanedBody).not.toContain("[Email Terakhir]");
    expect(cleanedBody).not.toContain("Mohon review versi awal");
    expect(cleanedBody).not.toContain("Versi tengah");
    expect(digests[0]?.category).toBe("FYI");
    expect(digests[0]?.extractiveSummary).toContain("Berikut notulen rapat final");
    expect(digests[0]?.extractiveSummary).not.toContain("Mohon review versi awal");
    // Digest e-old berdiri sendiri dengan isinya sendiri.
    expect(digests[2]?.entryId).toBe("e-old");
    expect(digests[2]?.cleanedBody).toContain("Mohon review versi awal");
    expect(digests[2]?.cleanedBody).not.toContain("Staff IT");
    expect(digests[2]?.cleanedBody).not.toContain("Berikut notulen rapat final");
  });

  it("cleanedBody tiap email tetap <= 8000", () => {
    const digests = buildEmailDigests([
      raw({
        entryId: "e-old",
        receivedAt: "2026-12-12T01:00:00.000Z",
        bodyText: "Konteks lama. ".repeat(1000),
      }),
      raw({
        entryId: "e-new",
        receivedAt: "2026-12-12T03:00:00.000Z",
        bodyText: "Email terakhir unik untuk direview.",
      }),
    ]);
    expect(digests).toHaveLength(2);
    const cleanedBody = digests[0]?.cleanedBody ?? "";
    expect(cleanedBody.length).toBeLessThanOrEqual(8000);
    expect(cleanedBody).toContain("Email terakhir unik untuk direview.");
    expect(digests[1]?.cleanedBody.length).toBeLessThanOrEqual(8000);
    expect(digests[1]?.cleanedBody).toContain("Konteks lama.");
  });
});
