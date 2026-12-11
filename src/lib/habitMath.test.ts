import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import { consistency30, habitStreaks, routineBlock, sortByRoutine } from "./habitMath";
import type { LocalDate } from "../types/domain";

const today: LocalDate = "2026-12-09";

function logsFor(habitId: string, count: number, end: LocalDate = today) {
  return Array.from({ length: count }, (_, i) => ({
    habitId,
    logDate: addDays(end, -i),
    completed: true,
  }));
}

describe("habitMath", () => {
  it("routineBlock maps hours to blocks", () => {
    expect(routineBlock(new Date("2026-12-09T10:59:00+08:00"))).toBe("Pagi");
    expect(routineBlock(new Date("2026-12-09T11:00:00+08:00"))).toBe("Siang");
    expect(routineBlock(new Date("2026-12-09T17:00:00+08:00"))).toBe("Malam");
    expect(routineBlock(new Date("2026-12-09T00:00:00+08:00"))).toBe("Pagi");
    expect(routineBlock(new Date("2026-12-09T16:59:00+08:00"))).toBe("Siang");
    expect(routineBlock(new Date("2026-12-09T23:59:00+08:00"))).toBe("Malam");
  });

  it("sortByRoutine puts current block first, then cyclic, then sortOrder", () => {
    const items = [
      { routineTime: "Pagi" as const, sortOrder: 2 },
      { routineTime: "Siang" as const, sortOrder: 1 },
      { routineTime: "Malam" as const, sortOrder: 1 },
      { routineTime: "Pagi" as const, sortOrder: 1 },
    ];
    expect(sortByRoutine(items, "Malam").map((i) => i.routineTime)).toEqual([
      "Malam",
      "Pagi",
      "Pagi",
      "Siang",
    ]);
    expect(sortByRoutine(items, "Malam").slice(1, 3).map((i) => i.sortOrder)).toEqual([1, 2]);
    expect(sortByRoutine(items, "Pagi").map((i) => i.routineTime)).toEqual([
      "Pagi",
      "Pagi",
      "Siang",
      "Malam",
    ]);
    expect(sortByRoutine(items, "Siang").map((i) => i.routineTime)).toEqual([
      "Siang",
      "Malam",
      "Pagi",
      "Pagi",
    ]);
  });

  it("consistency30 is 100 for target 7 with 30 completed logs", () => {
    const habits = [{ id: "h1", targetPerWeek: 7, createdAt: "2026-10-01T00:00:00.000Z" }];
    expect(consistency30(habits, logsFor("h1", 30), today)).toBe(100);
  });

  it("consistency30 rounds target 5 with 15 logs to 70", () => {
    const habits = [{ id: "h1", targetPerWeek: 5, createdAt: "2026-10-01T00:00:00.000Z" }];
    expect(consistency30(habits, logsFor("h1", 15), today)).toBe(70);
  });

  it("consistency30 is 100 for habit created today with 1 log", () => {
    const habits = [{ id: "h1", targetPerWeek: 7, createdAt: "2026-12-09T01:00:00.000Z" }];
    expect(consistency30(habits, logsFor("h1", 1), today)).toBe(100);
  });

  it("consistency30 returns null without habits", () => {
    expect(consistency30([], logsFor("h1", 30), today)).toBeNull();
  });

  it("consistency30 ignores logs outside the 30-day window and incomplete logs", () => {
    const habits = [{ id: "h1", targetPerWeek: 7, createdAt: "2026-10-01T00:00:00.000Z" }];
    const logs = [
      ...logsFor("h1", 10),
      { habitId: "h1", logDate: addDays(today, -30), completed: true },
      { habitId: "h1", logDate: today, completed: false },
    ];
    expect(consistency30(habits, logs, today)).toBe(33);
  });

  it("consistency30 caps done at expected per habit", () => {
    const habits = [{ id: "h1", targetPerWeek: 1, createdAt: "2026-10-01T00:00:00.000Z" }];
    expect(consistency30(habits, logsFor("h1", 30), today)).toBe(100);
  });

  it("habitStreaks counts consecutive days ending today or yesterday", () => {
    const logs = [
      ...logsFor("h1", 4, today),
      ...logsFor("h2", 8, addDays(today, -1)),
      ...logsFor("h3", 3, addDays(today, -2)),
      { habitId: "h4", logDate: addDays(today, 1), completed: true },
      { habitId: "h4", logDate: today, completed: false },
    ];
    expect(habitStreaks(logs, today)).toEqual({
      h1: 4,
      h2: 8,
      h3: 0,
    });
  });
});
