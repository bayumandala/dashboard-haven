import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import {
  computeHabitStats,
  consistency30,
  evaluateGoalMet,
  formatFrequencyLabel,
  habitStreaks,
  isScheduledOnDate,
  routineBlock,
  sortByRoutine,
} from "./habitMath";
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

  it("isScheduledOnDate respects weekdays, interval, and date bounds", () => {
    // 2026-12-09 is Wednesday (ISO weekday 3)
    const weekdaysHabit = {
      frequencyType: "weekdays" as const,
      frequencyConfig: "[1,3,5]",
      startDate: "2026-12-01",
      endDate: "2026-12-31",
      createdAt: "2026-12-01T00:00:00.000Z",
    };
    expect(isScheduledOnDate(weekdaysHabit, "2026-12-09")).toBe(true); // Wed
    expect(isScheduledOnDate(weekdaysHabit, "2026-12-10")).toBe(false); // Thu
    expect(isScheduledOnDate(weekdaysHabit, "2026-11-30")).toBe(false); // before start

    const intervalHabit = {
      frequencyType: "interval" as const,
      frequencyConfig: JSON.stringify({ every: 3 }),
      startDate: "2026-12-01",
      endDate: null,
      createdAt: "2026-12-01T00:00:00.000Z",
    };
    expect(isScheduledOnDate(intervalHabit, "2026-12-01")).toBe(true);
    expect(isScheduledOnDate(intervalHabit, "2026-12-02")).toBe(false);
    expect(isScheduledOnDate(intervalHabit, "2026-12-04")).toBe(true);
  });

  it("evaluateGoalMet checks at_least, less_than, and exact operators", () => {
    expect(evaluateGoalMet(8, 8, "at_least")).toBe(true);
    expect(evaluateGoalMet(7, 8, "at_least")).toBe(false);
    expect(evaluateGoalMet(2, 3, "less_than")).toBe(true);
    expect(evaluateGoalMet(4, 3, "less_than")).toBe(false);
    expect(evaluateGoalMet(8, 8, "exact")).toBe(true);
    expect(evaluateGoalMet(9, 8, "exact")).toBe(false);
  });

  it("computeHabitStats preserves streak across skipped days and unscheduled days", () => {
    const habit = {
      frequencyType: "weekdays" as const,
      frequencyConfig: "[1,3,5]", // Mon, Wed, Fri
      targetPerWeek: 3,
      startDate: "2026-12-01",
      endDate: null,
      createdAt: "2026-12-01T00:00:00.000Z",
    };
    // 2026-12-02 Wed (done), 2026-12-04 Fri (skipped), 2026-12-07 Mon (done), 2026-12-09 Wed (done)
    const logs = [
      { logDate: "2026-12-02", completed: true, status: "done" as const },
      { logDate: "2026-12-04", completed: false, status: "skipped" as const },
      { logDate: "2026-12-07", completed: true, status: "done" as const },
      { logDate: "2026-12-09", completed: true, status: "done" as const },
    ];
    const stats = computeHabitStats(habit, logs, "2026-12-09");
    expect(stats.currentStreak).toBe(3);
    expect(stats.bestStreak).toBe(3);
    expect(stats.totalDone).toBe(3);
    expect(stats.totalSkipped).toBe(1);
    expect(stats.rate30).toBe(100);
  });

  it("formatFrequencyLabel renders readable Indonesian labels", () => {
    expect(
      formatFrequencyLabel({ frequencyType: "daily", frequencyConfig: null, targetPerWeek: 7 }),
    ).toBe("Setiap hari");
    expect(
      formatFrequencyLabel({ frequencyType: "weekdays", frequencyConfig: "[1,3,5]", targetPerWeek: 3 }),
    ).toBe("Sen · Rab · Jum");
    expect(
      formatFrequencyLabel({ frequencyType: "days_per_week", frequencyConfig: null, targetPerWeek: 4 }),
    ).toBe("4x / minggu");
    expect(
      formatFrequencyLabel({ frequencyType: "interval", frequencyConfig: '{"every":2}', targetPerWeek: 3 }),
    ).toBe("Setiap 2 hari");
  });
});
