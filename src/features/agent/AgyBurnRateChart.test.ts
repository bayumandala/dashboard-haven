import { describe, expect, it } from "vitest";
import type { AgyQuotaSnapshot } from "../../db/repos/agentRepo";
import { buildWeeklyPeriods } from "./AgyBurnRateChart";

function makeSnap(
  id: number,
  recordedAt: string,
  remainingPct: number,
  resetAt: string | null,
  overrides: Partial<AgyQuotaSnapshot> = {},
): AgyQuotaSnapshot {
  return {
    id,
    modelGroup: "Gemini",
    windowLabel: "Weekly",
    remainingPct,
    resetAt,
    recordedAt,
    ...overrides,
  };
}

describe("buildWeeklyPeriods", () => {
  it("splits snapshots into separate periods when weekly resetAt advances", () => {
    const snapshots = [
      makeSnap(1, "2026-12-07T10:00:00.000Z", 95, "2026-12-13T08:00:00.000Z"),
      makeSnap(2, "2026-12-10T10:00:00.000Z", 40, "2026-12-13T08:00:00.000Z"),
      makeSnap(3, "2026-12-13T09:00:00.000Z", 100, "2026-12-20T08:00:00.000Z"),
      makeSnap(4, "2026-12-15T12:00:00.000Z", 70, "2026-12-20T08:00:00.000Z"),
      makeSnap(5, "2026-12-20T08:15:00.000Z", 100, "2026-12-27T08:00:00.000Z"),
    ];

    const periods = buildWeeklyPeriods(snapshots);
    expect(periods).toHaveLength(3);
    expect(periods[0].points.map((p) => p.id)).toEqual([1, 2]);
    expect(periods[1].points.map((p) => p.id)).toEqual([3, 4]);
    expect(periods[2].points.map((p) => p.id)).toEqual([5]);
    expect(periods[2].endMs).toBe(Date.parse("2026-12-27T08:00:00.000Z"));
    expect(periods[2].startMs).toBe(Date.parse("2026-12-20T08:00:00.000Z"));
  });

  it("clusters minor resetAt jitter within 12 hours into the same weekly period", () => {
    const snapshots = [
      makeSnap(1, "2026-12-14T10:00:00.000Z", 90, "2026-12-20T08:00:00.000Z"),
      makeSnap(2, "2026-12-15T10:00:00.000Z", 75, "2026-12-20T08:02:30.000Z"),
    ];

    const periods = buildWeeklyPeriods(snapshots);
    expect(periods).toHaveLength(1);
    expect(periods[0].points.map((p) => p.id)).toEqual([1, 2]);
  });

  it("ignores 5h windows and prefers Gemini Weekly", () => {
    const snapshots = [
      makeSnap(1, "2026-12-14T10:00:00.000Z", 50, "2026-12-14T15:00:00.000Z", {
        windowLabel: "5h",
      }),
      makeSnap(2, "2026-12-14T10:00:00.000Z", 80, "2026-12-20T08:00:00.000Z", {
        modelGroup: "Claude",
        windowLabel: "Weekly",
      }),
      makeSnap(3, "2026-12-14T10:00:00.000Z", 90, "2026-12-20T08:00:00.000Z", {
        modelGroup: "Gemini",
        windowLabel: "Weekly",
      }),
    ];

    const periods = buildWeeklyPeriods(snapshots);
    expect(periods).toHaveLength(1);
    expect(periods[0].points.map((p) => p.id)).toEqual([3]);
  });

  it("attaches snapshots without resetAt to matching period or calendar week fallback", () => {
    const snapshots = [
      makeSnap(1, "2026-12-15T10:00:00.000Z", 85, null),
      makeSnap(2, "2026-12-16T10:00:00.000Z", 70, "2026-12-20T08:00:00.000Z"),
      makeSnap(3, "2026-12-01T10:00:00.000Z", 50, null),
    ];

    const periods = buildWeeklyPeriods(snapshots);
    expect(periods).toHaveLength(2);
    expect(periods[0].points.map((p) => p.id)).toEqual([3]);
    expect(periods[1].points.map((p) => p.id)).toEqual([1, 2]);
  });
});
