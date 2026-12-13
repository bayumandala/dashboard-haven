import { describe, expect, it } from "vitest";
import { formatResetText, parseAgyQuota } from "./quotaParser";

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
