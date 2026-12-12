import { describe, expect, it } from "vitest";
import {
  buildDailyMitSeries,
  buildHabitConsistencySeries,
  computeEnergyFocusCorrelation,
} from "./analyticsMath";
import type { LocalDate } from "../types/domain";

const dates: LocalDate[] = ["2026-12-07", "2026-12-08", "2026-12-09"];

describe("analyticsMath", () => {
  it("buildDailyMitSeries counts MIT done vs total per date", () => {
    const tasks = [
      { priority: "MIT", dueDate: "2026-12-07" as LocalDate, isDone: true },
      { priority: "MIT", dueDate: "2026-12-07" as LocalDate, isDone: false },
      { priority: "MIT", dueDate: "2026-12-08" as LocalDate, isDone: true },
      { priority: "Reguler", dueDate: "2026-12-08" as LocalDate, isDone: true },
      { priority: "MIT", dueDate: "2026-12-20" as LocalDate, isDone: true },
    ];
    expect(buildDailyMitSeries(dates, tasks)).toEqual([
      { date: "2026-12-07", total: 2, done: 1, pct: 50 },
      { date: "2026-12-08", total: 1, done: 1, pct: 100 },
      { date: "2026-12-09", total: 0, done: 0, pct: null },
    ]);
  });

  it("buildDailyMitSeries falls back to completedAt date when dueDate is null", () => {
    const tasks = [
      {
        priority: "MIT",
        dueDate: null,
        isDone: true,
        completedAt: "2026-12-08T02:00:00.000Z",
      },
    ];
    const series = buildDailyMitSeries(dates, tasks);
    expect(series.reduce((sum, p) => sum + p.total, 0)).toBe(1);
  });

  it("buildHabitConsistencySeries computes daily percentage and null without habits", () => {
    const habits = [{ id: "h1" }, { id: "h2" }];
    const logs = [
      { habitId: "h1", logDate: "2026-12-07" as LocalDate, completed: true },
      { habitId: "h2", logDate: "2026-12-07" as LocalDate, completed: true },
      { habitId: "h1", logDate: "2026-12-08" as LocalDate, completed: true },
      { habitId: "h1", logDate: "2026-12-08" as LocalDate, completed: false },
      { habitId: "lain", logDate: "2026-12-08" as LocalDate, completed: true },
    ];
    expect(buildHabitConsistencySeries(dates, habits, logs).map((p) => p.pct)).toEqual([
      100, 50, 0,
    ]);
    expect(buildHabitConsistencySeries(dates, [], logs).map((p) => p.pct)).toEqual([
      null, null, null,
    ]);
  });

  it("computeEnergyFocusCorrelation groups average MIT completion per score level", () => {
    const mitSeries = buildDailyMitSeries(dates, [
      { priority: "MIT", dueDate: "2026-12-07", isDone: true },
      { priority: "MIT", dueDate: "2026-12-08", isDone: true },
      { priority: "MIT", dueDate: "2026-12-08", isDone: false },
      { priority: "MIT", dueDate: "2026-12-09", isDone: false },
    ]);
    const reviews = [
      { reviewDate: "2026-12-07" as LocalDate, energyScore: 5, focusScore: 4 },
      { reviewDate: "2026-12-08" as LocalDate, energyScore: 5, focusScore: 2 },
      { reviewDate: "2026-12-09" as LocalDate, energyScore: 1, focusScore: 2 },
      { reviewDate: "2026-12-09" as LocalDate, energyScore: null, focusScore: null },
    ];
    const result = computeEnergyFocusCorrelation(reviews, mitSeries);
    expect(result.byEnergy.find((g) => g.score === 5)).toMatchObject({
      days: 2,
      totalMit: 3,
      doneMit: 2,
      avgMitPct: 75,
    });
    expect(result.byEnergy.find((g) => g.score === 1)?.avgMitPct).toBe(0);
    expect(result.byEnergy.find((g) => g.score === 3)?.avgMitPct).toBeNull();
    expect(result.byFocus.find((g) => g.score === 4)?.avgMitPct).toBe(100);
    expect(result.byFocus.find((g) => g.score === 2)?.avgMitPct).toBe(25);
    expect(result.byEnergy).toHaveLength(5);
    expect(result.byFocus).toHaveLength(5);
  });

  it("computeEnergyFocusCorrelation weekly summary uses last 7 days only", () => {
    const allDates: LocalDate[] = Array.from({ length: 10 }, (_, i) =>
      `2026-12-${String(i + 1).padStart(2, "0")}`.slice(0, 10),
    );
    const tasks = [
      { priority: "MIT", dueDate: allDates[0], isDone: true },
      { priority: "MIT", dueDate: allDates[9], isDone: true },
      { priority: "MIT", dueDate: allDates[9], isDone: false },
    ];
    const series = buildDailyMitSeries(allDates, tasks);
    const result = computeEnergyFocusCorrelation(
      [
        { reviewDate: allDates[0], energyScore: 1, focusScore: 1 },
        { reviewDate: allDates[9], energyScore: 4, focusScore: 2 },
      ],
      series,
    );
    expect(result.weekly).toEqual({
      from: allDates[3],
      to: allDates[9],
      days: 7,
      totalMit: 2,
      doneMit: 1,
      mitPct: 50,
      reviewDays: 1,
      avgEnergy: 4,
      avgFocus: 2,
    });
  });

  it("empty inputs produce nulls without NaN", () => {
    expect(buildDailyMitSeries([], [])).toEqual([]);
    expect(buildHabitConsistencySeries([], [], [])).toEqual([]);
    const result = computeEnergyFocusCorrelation([], []);
    expect(result.byEnergy.every((g) => g.avgMitPct === null && g.days === 0)).toBe(true);
    expect(result.byFocus.every((g) => g.avgMitPct === null && g.days === 0)).toBe(true);
    expect(result.weekly).toEqual({
      from: null,
      to: null,
      days: 0,
      totalMit: 0,
      doneMit: 0,
      mitPct: null,
      reviewDays: 0,
      avgEnergy: null,
      avgFocus: null,
    });
    expect(JSON.stringify(result)).not.toContain("NaN");
  });
});
