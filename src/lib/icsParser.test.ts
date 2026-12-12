import { describe, expect, it } from "vitest";
import { parseIcsFeed } from "./icsParser";

const RANGE = {
  from: "2026-12-01T00:00:00.000Z",
  to: "2027-01-01T00:00:00.000Z",
};

function feed(...vevents: string[]): string {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    ...vevents,
    "END:VCALENDAR",
  ].join("\r\n");
}

function vevent(lines: string[]): string {
  return ["BEGIN:VEVENT", ...lines, "END:VEVENT"].join("\r\n");
}

function parse(raw: string, range = RANGE) {
  return parseIcsFeed(raw, "outlook", range);
}

describe("parseIcsFeed dasar", () => {
  it("mem-parse event UTC tunggal", () => {
    const events = parse(
      feed(
        vevent([
          "UID:event-1",
          "SUMMARY:Standup pagi",
          "DTSTART:20261212T090000Z",
          "DTEND:20261212T100000Z",
          "LOCATION:Ruang A",
        ]),
      ),
    );
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      externalUid: "event-1",
      source: "outlook",
      title: "Standup pagi",
      location: "Ruang A",
      meetingUrl: null,
      body: null,
      startTime: "2026-12-12T09:00:00.000Z",
      endTime: "2026-12-12T10:00:00.000Z",
      isAllDay: false,
      responseStatus: "confirmed",
    });
  });

  it("melakukan line unfolding dan unescape teks", () => {
    const raw = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "UID:event-unescape",
      "SUMMARY:Meeting\\, mingguan\\; ruang \\\\ utama",
      " produc",
      " tion",
      "DESCRIPTION:Baris pertama\\nBaris kedua https://meet.google.com/abc-defg-hij",
      "DTSTART:20261212T090000Z",
      "DTEND:20261212T100000Z",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const events = parse(raw);
    expect(events).toHaveLength(1);
    expect(events[0]?.title).toBe("Meeting, mingguan; ruang \\ utamaproduction");
    expect(events[0]?.meetingUrl).toBe("https://meet.google.com/abc-defg-hij");
    expect(events[0]?.body).toBe("Baris pertama\nBaris kedua https://meet.google.com/abc-defg-hij");
  });

  it("unfold tab setelah CRLF", () => {
    const raw =
      "BEGIN:VEVENT\r\nUID:event-tab\r\nSUMMARY:Judul\r\n\tlanjutan\r\nDTSTART:20261212T090000Z\r\nDTEND:20261212T100000Z\r\nEND:VEVENT";
    expect(parse(raw)[0]?.title).toBe("Judullanjutan");
  });

  it("mem-parse all-day event dengan VALUE=DATE", () => {
    const events = parse(
      feed(
        vevent([
          "UID:event-allday",
          "SUMMARY:Cuti",
          "DTSTART;VALUE=DATE:20261212",
          "DTEND;VALUE=DATE:20261213",
        ]),
      ),
    );
    expect(events[0]).toMatchObject({
      startTime: new Date(2026, 11, 12, 0, 0, 0).toISOString(),
      endTime: new Date(2026, 11, 13, 0, 0, 0).toISOString(),
      isAllDay: true,
    });
  });

  it("all-day tanpa DTEND berdurasi satu hari", () => {
    const events = parse(
      feed(vevent(["UID:event-allday-2", "SUMMARY:Cuti", "DTSTART;VALUE=DATE:20261212"])),
    );
    expect(events[0]?.endTime).toBe(new Date(2026, 11, 13, 0, 0, 0).toISOString());
  });

  it("timed event tanpa DTEND/DURATION berdurasi 30 menit", () => {
    const events = parse(
      feed(vevent(["UID:event-30", "SUMMARY:Kilatan", "DTSTART:20261212T090000Z"])),
    );
    expect(events[0]?.endTime).toBe("2026-12-12T09:30:00.000Z");
  });

  it("memakai DURATION bila DTEND kosong", () => {
    const events = parse(
      feed(
        vevent([
          "UID:event-duration",
          "SUMMARY:Satu jam",
          "DTSTART:20261212T090000Z",
          "DURATION:PT1H",
        ]),
      ),
    );
    expect(events[0]?.endTime).toBe("2026-12-12T10:00:00.000Z");
  });

  it("SUMMARY kosong memakai fallback dan judul panjang dipangkas 300 karakter", () => {
    const events = parse(
      feed(
        vevent(["UID:event-no-title", "DTSTART:20261212T090000Z", "DTEND:20261212T100000Z"]),
        vevent([
          "UID:event-long",
          `SUMMARY:${"a".repeat(310)}`,
          "DTSTART:20261212T110000Z",
          "DTEND:20261212T120000Z",
        ]),
      ),
    );
    expect(events[0]?.title).toBe("(Tanpa judul)");
    expect(events[1]?.title).toHaveLength(300);
  });

  it("memakai source google dari argumen", () => {
    const events = parseIcsFeed(
      feed(vevent(["UID:g1", "SUMMARY:Pribadi", "DTSTART:20261212T090000Z", "DTEND:20261212T100000Z"])),
      "google",
      RANGE,
    );
    expect(events[0]?.source).toBe("google");
  });

  it("hanya mengembalikan occurrence yang beririsan dengan range", () => {
    const events = parse(
      feed(
        vevent(["UID:dalam", "SUMMARY:Dalam", "DTSTART:20261212T090000Z", "DTEND:20261212T100000Z"]),
        vevent(["UID:luar", "SUMMARY:Luar", "DTSTART:20270105T090000Z", "DTEND:20270105T100000Z"]),
      ),
    );
    expect(events.map((e) => e.externalUid)).toEqual(["dalam"]);
  });
});

describe("zona waktu", () => {
  it("TZID Asia/Makassar dikonversi ke UTC", () => {
    const events = parse(
      feed(
        vevent([
          "UID:tz-makassar",
          "SUMMARY:Makassar",
          "DTSTART;TZID=Asia/Makassar:20261212T090000",
          "DTEND;TZID=Asia/Makassar:20261212T100000",
        ]),
      ),
    );
    expect(events[0]?.startTime).toBe("2026-12-12T01:00:00.000Z");
    expect(events[0]?.endTime).toBe("2026-12-12T02:00:00.000Z");
  });

  it("TZID Asia/Jakarta dan Asia/Singapore dikonversi ke UTC", () => {
    const events = parse(
      feed(
        vevent([
          "UID:tz-jakarta",
          "SUMMARY:Jakarta",
          "DTSTART;TZID=Asia/Jakarta:20261212T090000",
          "DTEND;TZID=Asia/Jakarta:20261212T100000",
        ]),
        vevent([
          "UID:tz-singapore",
          "SUMMARY:Singapore",
          "DTSTART;TZID=Asia/Singapore:20261212T090000",
          "DTEND;TZID=Asia/Singapore:20261212T100000",
        ]),
      ),
    );
    expect(events[0]?.startTime).toBe("2026-12-12T02:00:00.000Z");
    expect(events[1]?.startTime).toBe("2026-12-12T01:00:00.000Z");
  });

  it("TZID Windows SE Asia Standard Time dipetakan", () => {
    const events = parse(
      feed(
        vevent([
          "UID:tz-win-seasia",
          "SUMMARY:Windows",
          "DTSTART;TZID=SE Asia Standard Time:20261212T090000",
          "DTEND;TZID=SE Asia Standard Time:20261212T100000",
        ]),
      ),
    );
    expect(events[0]?.startTime).toBe("2026-12-12T02:00:00.000Z");
  });

  it("TZID Windows Singapore dan W. Australia dipetakan", () => {
    const events = parse(
      feed(
        vevent([
          "UID:tz-win-sg",
          "SUMMARY:SG",
          "DTSTART;TZID=Singapore Standard Time:20261212T090000",
          "DTEND;TZID=Singapore Standard Time:20261212T100000",
        ]),
        vevent([
          "UID:tz-win-au",
          "SUMMARY:AU",
          "DTSTART;TZID=W. Australia Standard Time:20261212T090000",
          "DTEND;TZID=W. Australia Standard Time:20261212T100000",
        ]),
      ),
    );
    expect(events[0]?.startTime).toBe("2026-12-12T01:00:00.000Z");
    expect(events[1]?.startTime).toBe("2026-12-12T01:00:00.000Z");
  });

  it("floating time ditafsirkan sebagai waktu lokal sistem", () => {
    const events = parse(
      feed(
        vevent([
          "UID:floating",
          "SUMMARY:Lokal",
          "DTSTART:20261212T090000",
          "DTEND:20261212T100000",
        ]),
      ),
    );
    expect(events[0]?.startTime).toBe(new Date(2026, 11, 12, 9, 0, 0).toISOString());
  });
});

describe("status kehadiran", () => {
  function one(extra: string[]): ReturnType<typeof parse>[number] {
    return parse(
      feed(
        vevent([
          "UID:status-event",
          "SUMMARY:Status",
          "DTSTART:20261212T090000Z",
          "DTEND:20261212T100000Z",
          ...extra,
        ]),
      ),
    )[0] as ReturnType<typeof parse>[number];
  }

  it("STATUS:CANCELLED menjadi declined", () => {
    expect(one(["STATUS:CANCELLED"]).responseStatus).toBe("declined");
  });

  it("PARTSTAT=DECLINED menjadi declined", () => {
    expect(
      one(["ATTENDEE;PARTSTAT=DECLINED:mailto:a@example.com"]).responseStatus,
    ).toBe("declined");
  });

  it("STATUS:TENTATIVE menjadi tentative", () => {
    expect(one(["STATUS:TENTATIVE"]).responseStatus).toBe("tentative");
  });

  it("PARTSTAT=TENTATIVE dan NEEDS-ACTION menjadi tentative", () => {
    expect(
      one(["ATTENDEE;PARTSTAT=TENTATIVE:mailto:a@example.com"]).responseStatus,
    ).toBe("tentative");
    expect(
      one(["ATTENDEE;PARTSTAT=NEEDS-ACTION:mailto:a@example.com"]).responseStatus,
    ).toBe("tentative");
  });

  it("CONFIRMED dan ACCEPTED menjadi confirmed", () => {
    expect(one(["STATUS:CONFIRMED"]).responseStatus).toBe("confirmed");
    expect(
      one(["ATTENDEE;PARTSTAT=ACCEPTED:mailto:a@example.com"]).responseStatus,
    ).toBe("confirmed");
  });
});

describe("ekstraksi meetingUrl", () => {
  it("mengambil URL Teams dari properti URL", () => {
    const events = parse(
      feed(
        vevent([
          "UID:meet-teams",
          "SUMMARY:Teams",
          "URL:https://teams.microsoft.com/l/meetup-join/abc",
          "DTSTART:20261212T090000Z",
          "DTEND:20261212T100000Z",
        ]),
      ),
    );
    expect(events[0]?.meetingUrl).toBe("https://teams.microsoft.com/l/meetup-join/abc");
  });

  it("mengambil URL Zoom dari DESCRIPTION", () => {
    const events = parse(
      feed(
        vevent([
          "UID:meet-zoom",
          "SUMMARY:Zoom",
          "DESCRIPTION:Bergabung di https://zoom.us/j/123456789 untuk rapat.",
          "DTSTART:20261212T090000Z",
          "DTEND:20261212T100000Z",
        ]),
      ),
    );
    expect(events[0]?.meetingUrl).toBe("https://zoom.us/j/123456789");
  });

  it("mengambil URL Google Meet dari LOCATION dengan subdomain", () => {
    const events = parse(
      feed(
        vevent([
          "UID:meet-google",
          "SUMMARY:Meet",
          "LOCATION:https://meet.google.com/abc-defg-hij",
          "DTSTART:20261212T090000Z",
          "DTEND:20261212T100000Z",
        ]),
      ),
    );
    expect(events[0]?.meetingUrl).toBe("https://meet.google.com/abc-defg-hij");
  });

  it("mengabaikan URL bukan domain rapat", () => {
    const events = parse(
      feed(
        vevent([
          "UID:meet-none",
          "SUMMARY:Docs",
          "DESCRIPTION:Lihat https://example.com/dokumen",
          "DTSTART:20261212T090000Z",
          "DTEND:20261212T100000Z",
        ]),
      ),
    );
    expect(events[0]?.meetingUrl).toBeNull();
  });
});

describe("ekspansi RRULE", () => {
  it("DAILY dengan COUNT", () => {
    const events = parse(
      feed(
        vevent([
          "UID:rrule-daily",
          "SUMMARY:Harian",
          "DTSTART:20261212T090000Z",
          "DTEND:20261212T100000Z",
          "RRULE:FREQ=DAILY;COUNT=3",
        ]),
      ),
    );
    expect(events.map((e) => e.startTime)).toEqual([
      "2026-12-12T09:00:00.000Z",
      "2026-12-13T09:00:00.000Z",
      "2026-12-14T09:00:00.000Z",
    ]);
    expect(events.map((e) => e.endTime)).toEqual([
      "2026-12-12T10:00:00.000Z",
      "2026-12-13T10:00:00.000Z",
      "2026-12-14T10:00:00.000Z",
    ]);
  });

  it("WEEKLY dengan BYDAY=MO,WE,FR", () => {
    const events = parse(
      feed(
        vevent([
          "UID:rrule-weekly",
          "SUMMARY:Mingguan",
          "DTSTART:20261207T090000Z",
          "DTEND:20261207T100000Z",
          "RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR",
        ]),
      ),
      { from: "2026-12-07T00:00:00.000Z", to: "2026-12-14T00:00:00.000Z" },
    );
    expect(events.map((e) => e.startTime)).toEqual([
      "2026-12-07T09:00:00.000Z",
      "2026-12-09T09:00:00.000Z",
      "2026-12-11T09:00:00.000Z",
    ]);
  });

  it("DAILY dengan UNTIL inklusif", () => {
    const events = parse(
      feed(
        vevent([
          "UID:rrule-until",
          "SUMMARY:Sampai",
          "DTSTART:20261212T090000Z",
          "DTEND:20261212T100000Z",
          "RRULE:FREQ=DAILY;UNTIL=20261214T090000Z",
        ]),
      ),
    );
    expect(events.map((e) => e.startTime)).toEqual([
      "2026-12-12T09:00:00.000Z",
      "2026-12-13T09:00:00.000Z",
      "2026-12-14T09:00:00.000Z",
    ]);
  });

  it("menghormati EXDATE", () => {
    const events = parse(
      feed(
        vevent([
          "UID:rrule-exdate",
          "SUMMARY:Dikecualikan",
          "DTSTART:20261212T090000Z",
          "DTEND:20261212T100000Z",
          "RRULE:FREQ=DAILY;COUNT=5",
          "EXDATE:20261213T090000Z",
        ]),
      ),
    );
    expect(events.map((e) => e.startTime)).toEqual([
      "2026-12-12T09:00:00.000Z",
      "2026-12-14T09:00:00.000Z",
      "2026-12-15T09:00:00.000Z",
      "2026-12-16T09:00:00.000Z",
    ]);
  });

  it("MONTHLY berulang setiap bulan", () => {
    const events = parse(
      feed(
        vevent([
          "UID:rrule-monthly",
          "SUMMARY:Bulanan",
          "DTSTART:20261212T090000Z",
          "DTEND:20261212T100000Z",
          "RRULE:FREQ=MONTHLY;COUNT=2",
        ]),
      ),
      { from: "2026-12-01T00:00:00.000Z", to: "2027-03-01T00:00:00.000Z" },
    );
    expect(events.map((e) => e.startTime)).toEqual([
      "2026-12-12T09:00:00.000Z",
      "2027-01-12T09:00:00.000Z",
    ]);
  });

  it("INTERVAL pada WEEKLY", () => {
    const events = parse(
      feed(
        vevent([
          "UID:rrule-weekly-interval",
          "SUMMARY:Dua mingguan",
          "DTSTART:20261207T090000Z",
          "DTEND:20261207T100000Z",
          "RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=2",
        ]),
      ),
    );
    expect(events.map((e) => e.startTime)).toEqual([
      "2026-12-07T09:00:00.000Z",
      "2026-12-21T09:00:00.000Z",
    ]);
  });

  it("override RECURRENCE-ID menggantikan occurrence master", () => {
    const events = parse(
      feed(
        vevent([
          "UID:rrule-override",
          "SUMMARY:Asli",
          "DTSTART:20261212T090000Z",
          "DTEND:20261212T100000Z",
          "RRULE:FREQ=DAILY;COUNT=3",
        ]),
        vevent([
          "UID:rrule-override",
          "SUMMARY:Pindahan",
          "RECURRENCE-ID:20261213T090000Z",
          "DTSTART:20261213T110000Z",
          "DTEND:20261213T120000Z",
        ]),
      ),
    );
    expect(events).toHaveLength(3);
    expect(events.map((e) => e.title)).toEqual(["Asli", "Asli", "Pindahan"]);
    expect(events[2]?.startTime).toBe("2026-12-13T11:00:00.000Z");
  });

  it("RRULE terbuka berhenti di batas range tanpa infinite loop", () => {
    const events = parse(
      feed(
        vevent([
          "UID:rrule-open",
          "SUMMARY:Terbuka",
          "DTSTART:20261212T090000Z",
          "DTEND:20261212T100000Z",
          "RRULE:FREQ=DAILY",
        ]),
      ),
      { from: "2026-12-12T00:00:00.000Z", to: "2026-12-15T00:00:00.000Z" },
    );
    expect(events).toHaveLength(3);
  });
});

describe("feed kosong dan rusak", () => {
  it("string kosong menghasilkan array kosong", () => {
    expect(parse("")).toEqual([]);
  });

  it("bukan ICS menghasilkan array kosong", () => {
    expect(parse("ini bukan feed sama sekali")).toEqual([]);
  });

  it("VEVENT tanpa DTSTART dilewati tanpa melempar error", () => {
    const raw = feed(vevent(["UID:rusak", "SUMMARY:Tidak ada tanggal"]));
    expect(() => parse(raw)).not.toThrow();
    expect(parse(raw)).toEqual([]);
  });

  it("tanggal tidak valid dilewati", () => {
    const raw = feed(
      vevent(["UID:rusak-2", "SUMMARY:X", "DTSTART:20261340T090000Z"]),
    );
    expect(parse(raw)).toEqual([]);
  });

  it("minggu sampah tidak melempar error", () => {
    expect(() => parse("\r\n\r\n;;::\nBEGIN:VEVENT\nUID:\nEND:VEVENT")).not.toThrow();
    expect(parse("\r\n\r\n;;::\nBEGIN:VEVENT\nUID:\nEND:VEVENT")).toEqual([]);
  });
});
