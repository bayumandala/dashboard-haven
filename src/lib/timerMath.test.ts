import { describe, expect, it } from "vitest";
import type { TimerSnapshot } from "../stores/timerStore";
import { elapsedMinutes, formatMMSS, hydrateDecision, remainingMs } from "./timerMath";

function snapshot(patch: Partial<TimerSnapshot> = {}): TimerSnapshot {
  return {
    status: "idle",
    sessionId: null,
    taskId: null,
    label: "",
    plannedMinutes: 25,
    startedAt: null,
    endMs: null,
    remainingMs: null,
    ...patch,
  };
}

describe("formatMMSS", () => {
  it("formats 25 minutes as 25:00", () => {
    expect(formatMMSS(25 * 60000)).toBe("25:00");
  });
  it("ceils sub-second remainders up", () => {
    expect(formatMMSS(1)).toBe("00:01");
  });
  it("formats zero as 00:00", () => {
    expect(formatMMSS(0)).toBe("00:00");
  });
});

describe("remainingMs", () => {
  it("running uses endMs - now", () => {
    const now = 1_000_000;
    const s = snapshot({ status: "running", endMs: now + 90_500 });
    expect(remainingMs(s, now)).toBe(90_500);
  });
  it("paused uses stored remainingMs independent of now", () => {
    const s = snapshot({ status: "paused", remainingMs: 30_000 });
    expect(remainingMs(s, 0)).toBe(30_000);
    expect(remainingMs(s, 999_999_999)).toBe(30_000);
  });
  it("idle uses planned minutes", () => {
    expect(remainingMs(snapshot(), 123)).toBe(25 * 60000);
  });
  it("running past end clamps to zero", () => {
    const s = snapshot({ status: "running", endMs: 100 });
    expect(remainingMs(s, 200)).toBe(0);
  });
});

describe("elapsedMinutes", () => {
  it("planned 25 with 10 minutes remaining is 15", () => {
    const now = 1_000_000;
    const s = snapshot({ status: "running", endMs: now + 10 * 60000 });
    expect(elapsedMinutes(s, now)).toBe(15);
  });
});

describe("hydrateDecision", () => {
  it("running past end finalizes", () => {
    const s = snapshot({ status: "running", endMs: 100 });
    expect(hydrateDecision(s, 200)).toBe("finalize-completed");
  });
  it("running before end resumes", () => {
    const s = snapshot({ status: "running", endMs: 300 });
    expect(hydrateDecision(s, 200)).toBe("resume");
  });
  it("paused stays paused", () => {
    expect(hydrateDecision(snapshot({ status: "paused" }), 200)).toBe("keep-paused");
  });
  it("null is idle", () => {
    expect(hydrateDecision(null, 200)).toBe("idle");
  });
});
