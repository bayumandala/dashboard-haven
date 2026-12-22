import { describe, expect, it } from "vitest";
import {
  computeQuotaPace,
  formatResetPaceText,
  formatResetText,
  formatUpdatedRelative,
  parseAgyQuota,
  sortQuotaItems,
  type QuotaItem,
} from "./quotaParser";

describe("parseAgyQuota", () => {
  it("parses agy /usage JSON groups and formats reset countdown", () => {
    const nowMs = Date.parse("2026-12-11T09:30:00Z");
    const sample = {
      command: {
        name: "usage",
        data: {
          groups: [
            {
              name: "Gemini Models",
              buckets: [
                {
                  id: "gemini-weekly",
                  window: "weekly",
                  remaining_fraction: 0.1089,
                  reset_time: "2026-12-13T00:42:00Z",
                },
              ],
            },
            {
              name: "Claude and GPT models",
              buckets: [
                {
                  id: "3p-5h",
                  window: "5h",
                  disabled: true,
                  remaining_fraction: 1,
                },
              ],
            },
          ],
        },
      },
    };

    const items = parseAgyQuota(sample, nowMs);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      id: "gemini-weekly",
      label: "Gemini - Weekly",
      percent: 11,
      remainingFraction: 0.1089,
      usedPercent: 89,
      windowDurationMs: 7 * 86_400_000,
      modelGroup: "Gemini",
      windowLabel: "Weekly",
      resetAt: "2026-12-13T00:42:00Z",
    });
    expect(items[0].resetText).not.toContain("Reset");
    expect(items[0].resetText).toContain("(1 hr 15 jam 12 mnt)");
    expect(items[1]).toEqual({
      id: "3p-5h",
      label: "Claude - 5h",
      percent: 100,
      remainingFraction: 1,
      usedPercent: 0,
      windowDurationMs: 5 * 3_600_000,
      resetText: "-",
      modelGroup: "Claude",
      windowLabel: "5h",
      resetAt: null,
    });
  });

  it("handles missing reset_time safely", () => {
    expect(formatResetText(undefined, 0)).toBe("-");
  });
});

describe("computeQuotaPace", () => {
  const base5h: QuotaItem = {
    id: "gemini-5h",
    label: "Gemini - 5h",
    percent: 88,
    remainingFraction: 0.88,
    usedPercent: 12,
    windowDurationMs: 5 * 3_600_000,
    resetText: "-",
    modelGroup: "Gemini",
    windowLabel: "5h",
    resetAt: "2026-12-22T15:00:00Z",
  };

  it("detects over_pace and projects run-out time before reset", () => {
    // Window is 10:00Z..15:00Z; at 10:10Z (10m elapsed) 12% is used -> ~73m left
    const nowMs = Date.parse("2026-12-22T10:10:00Z");
    const pace = computeQuotaPace(base5h, nowMs);
    expect(pace).not.toBeNull();
    expect(pace!.status).toBe("over_pace");
    expect(pace!.elapsedFraction).toBeCloseTo(10 / 300, 4);
    expect(pace!.runsOutAtMs).not.toBeNull();
    expect(pace!.runsOutAtMs!).toBeLessThan(Date.parse(base5h.resetAt!));
    expect(pace!.statusText).toMatch(/^Habis sekitar /);
    expect(pace!.compactStatusText).toMatch(/^Habis ~/);
  });

  it("marks on_track when linear projection exceeds reset time", () => {
    // 2h30m elapsed (50%), only 20% used -> safe
    const nowMs = Date.parse("2026-12-22T12:30:00Z");
    const pace = computeQuotaPace(
      { ...base5h, percent: 80, remainingFraction: 0.8, usedPercent: 20 },
      nowMs,
    );
    expect(pace).not.toBeNull();
    expect(pace!.status).toBe("on_track");
    expect(pace!.runsOutAtMs).toBeNull();
    expect(pace!.statusText).toBe("Aman sampai reset");
  });

  it("marks exhausted when remainingFraction is 0", () => {
    const nowMs = Date.parse("2026-12-22T12:00:00Z");
    const pace = computeQuotaPace(
      { ...base5h, percent: 0, remainingFraction: 0, usedPercent: 100 },
      nowMs,
    );
    expect(pace?.status).toBe("exhausted");
    expect(pace?.statusText).toBe("Kuota habis");
  });

  it("returns null when resetAt is missing", () => {
    expect(computeQuotaPace({ ...base5h, resetAt: null })).toBeNull();
  });
});

describe("quota formatting & sorting helpers", () => {
  it("sorts Gemini 5h before Gemini Weekly and Claude after Gemini", () => {
    const sorted = sortQuotaItems([
      {
        id: "c-w",
        label: "Claude - Weekly",
        percent: 20,
        remainingFraction: 0.2,
        usedPercent: 80,
        windowDurationMs: 7 * 86_400_000,
        resetText: "-",
        modelGroup: "Claude",
        windowLabel: "Weekly",
      },
      {
        id: "g-w",
        label: "Gemini - Weekly",
        percent: 68,
        remainingFraction: 0.68,
        usedPercent: 32,
        windowDurationMs: 7 * 86_400_000,
        resetText: "-",
        modelGroup: "Gemini",
        windowLabel: "Weekly",
      },
      {
        id: "g-5h",
        label: "Gemini - 5h",
        percent: 99,
        remainingFraction: 0.99,
        usedPercent: 1,
        windowDurationMs: 5 * 3_600_000,
        resetText: "-",
        modelGroup: "Gemini",
        windowLabel: "5h",
      },
    ]);
    expect(sorted.map((i) => i.id)).toEqual(["g-5h", "g-w", "c-w"]);
  });

  it("formats reset pace text and relative update timestamp", () => {
    const nowMs = Date.parse("2026-12-22T10:10:00Z");
    const item5h: QuotaItem = {
      id: "g-5h",
      label: "Gemini - 5h",
      percent: 88,
      remainingFraction: 0.88,
      usedPercent: 12,
      windowDurationMs: 5 * 3_600_000,
      resetText: "-",
      modelGroup: "Gemini",
      windowLabel: "5h",
      resetAt: "2026-12-22T15:00:00Z",
    };
    expect(formatResetPaceText(item5h, nowMs)).toBe("reset dlm 4j 50m");
    expect(formatUpdatedRelative(nowMs - 15_000, nowMs)).toBe("Baru diperbarui");
    expect(formatUpdatedRelative(nowMs - 5 * 60_000, nowMs)).toBe("Diperbarui 5 mnt lalu");
  });
});
