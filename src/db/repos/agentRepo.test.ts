import { describe, expect, it } from "vitest";
import { normalizeRepoPath, shouldSkipQuotaSnapshot } from "./agentRepo";

describe("normalizeRepoPath", () => {
  it("trims whitespace, converts forward slashes, and strips trailing slashes", () => {
    expect(normalizeRepoPath("  E:/02_workspace/dashboard-haven///  ")).toBe(
      "E:\\02_workspace\\dashboard-haven",
    );
  });

  it("strips trailing backslashes on regular paths", () => {
    expect(normalizeRepoPath("D:\\projects\\demo\\")).toBe("D:\\projects\\demo");
  });

  it("preserves root drive backslash", () => {
    expect(normalizeRepoPath("C:\\")).toBe("C:\\");
    expect(normalizeRepoPath("  c:///  ")).toBe("c:\\");
  });
});

describe("shouldSkipQuotaSnapshot", () => {
  const baseNow = Date.parse("2026-12-13T10:30:00.000Z");
  const nextInput = {
    modelGroup: "gemini-pro",
    windowLabel: "5h",
    remainingPct: 80,
    resetAt: "2026-12-13T15:00:00.000Z",
  };

  it("returns false when latest snapshot is null", () => {
    expect(shouldSkipQuotaSnapshot(null, nextInput, baseNow)).toBe(false);
  });

  it("returns true when values match and elapsed time is 10 minutes (<15m)", () => {
    const latest = {
      remainingPct: 80,
      resetAt: "2026-12-13T15:00:00.000Z",
      recordedAt: new Date(baseNow - 10 * 60_000).toISOString(),
    };
    expect(shouldSkipQuotaSnapshot(latest, nextInput, baseNow)).toBe(true);
  });

  it("returns false when values match but elapsed time is >= 15 minutes", () => {
    const latest = {
      remainingPct: 80,
      resetAt: "2026-12-13T15:00:00.000Z",
      recordedAt: new Date(baseNow - 15 * 60_000).toISOString(),
    };
    expect(shouldSkipQuotaSnapshot(latest, nextInput, baseNow)).toBe(false);
  });

  it("returns false when remainingPct changes even within 1 minute", () => {
    const latest = {
      remainingPct: 81,
      resetAt: "2026-12-13T15:00:00.000Z",
      recordedAt: new Date(baseNow - 60_000).toISOString(),
    };
    expect(shouldSkipQuotaSnapshot(latest, nextInput, baseNow)).toBe(false);
  });

  it("returns false when resetAt changes even if remainingPct is unchanged", () => {
    const latest = {
      remainingPct: 80,
      resetAt: "2026-12-13T16:00:00.000Z",
      recordedAt: new Date(baseNow - 60_000).toISOString(),
    };
    expect(shouldSkipQuotaSnapshot(latest, nextInput, baseNow)).toBe(false);
  });

  it("returns false when latest recordedAt is invalid date", () => {
    const latest = {
      remainingPct: 80,
      resetAt: "2026-12-13T15:00:00.000Z",
      recordedAt: "not-a-date",
    };
    expect(shouldSkipQuotaSnapshot(latest, nextInput, baseNow)).toBe(false);
  });
});
