import { describe, expect, it } from "vitest";
import { deadlineLabel, progressPct } from "./projectMath";

const today = "2026-12-09";

describe("projectMath", () => {
  it("progressPct computes rounded percentage", () => {
    expect(progressPct(7, 10)).toBe(70);
    expect(progressPct(1, 3)).toBe(33);
  });

  it("progressPct returns 0 when total is 0", () => {
    expect(progressPct(0, 0)).toBe(0);
  });

  it("deadlineLabel returns null without deadline", () => {
    expect(deadlineLabel(null, today)).toBeNull();
  });

  it("deadlineLabel marks far deadline as muted", () => {
    expect(deadlineLabel("2026-12-21", today)).toEqual({ text: "D-12", tone: "muted" });
  });

  it("deadlineLabel marks near deadline as warn", () => {
    expect(deadlineLabel("2026-12-12", today)).toEqual({ text: "D-3", tone: "warn" });
  });

  it("deadlineLabel marks today as warn", () => {
    expect(deadlineLabel("2026-12-09", today)).toEqual({ text: "Hari ini", tone: "warn" });
  });

  it("deadlineLabel marks past deadline as danger", () => {
    expect(deadlineLabel("2026-12-06", today)).toEqual({
      text: "Lewat 3 hari",
      tone: "danger",
    });
  });
});
