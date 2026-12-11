import { describe, expect, it } from "vitest";
import {
  addDays,
  formatLongId,
  localDayBoundsUtc,
  parseLocalDate,
  toLocalDate,
  todayLocal,
} from "./dates";

describe("dates", () => {
  it("todayLocal rolls over at WITA midnight", () => {
    expect(todayLocal(new Date("2026-12-09T16:30:00Z"))).toBe("2026-12-10");
  });

  it("localDayBoundsUtc returns WITA day bounds in UTC", () => {
    expect(localDayBoundsUtc("2026-12-10")).toEqual({
      startUtc: "2026-12-09T16:00:00.000Z",
      endUtc: "2026-12-10T16:00:00.000Z",
    });
  });

  it("addDays rolls over year boundary", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("formatLongId formats Indonesian long date", () => {
    expect(formatLongId("2026-12-09")).toBe("Rabu, 9 Desember 2026");
  });

  it("parseLocalDate is local midnight and round-trips via toLocalDate", () => {
    const d = parseLocalDate("2026-12-10");
    expect(d.getHours()).toBe(0);
    expect(d.getMinutes()).toBe(0);
    expect(toLocalDate(d)).toBe("2026-12-10");
  });

  it("addDays handles negative offsets", () => {
    expect(addDays("2026-12-10", -1)).toBe("2026-12-09");
  });
});
