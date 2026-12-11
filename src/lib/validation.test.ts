import { describe, expect, it } from "vitest";
import { validateEventInput, type LocalEventInput } from "./validation";

const base: LocalEventInput = {
  title: "Meeting SCG",
  date: "2026-12-09",
  startTime: "09:30",
  endTime: "10:30",
  isAllDay: false,
};

describe("validateEventInput", () => {
  it("accepts a valid input", () => {
    expect(validateEventInput(base).ok).toBe(true);
  });

  it("rejects empty and whitespace-only titles", () => {
    expect(validateEventInput({ ...base, title: "" }).ok).toBe(false);
    const result = validateEventInput({ ...base, title: "   " });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.title).toBeDefined();
  });

  it("rejects titles longer than 300 characters", () => {
    expect(validateEventInput({ ...base, title: "a".repeat(301) }).ok).toBe(false);
    expect(validateEventInput({ ...base, title: "a".repeat(300) }).ok).toBe(true);
  });

  it("rejects endTime <= startTime when not all-day", () => {
    const before = validateEventInput({ ...base, startTime: "10:00", endTime: "09:30" });
    expect(before.ok).toBe(false);
    if (!before.ok) expect(before.errors.endTime).toBeDefined();

    const equal = validateEventInput({ ...base, startTime: "10:00", endTime: "10:00" });
    expect(equal.ok).toBe(false);
    if (!equal.ok) expect(equal.errors.endTime).toBeDefined();
  });

  it("allows endTime <= startTime for all-day events", () => {
    expect(
      validateEventInput({ ...base, isAllDay: true, startTime: "10:00", endTime: "09:30" }).ok,
    ).toBe(true);
  });

  it("rejects meetingUrl without http/https scheme", () => {
    const result = validateEventInput({ ...base, meetingUrl: "teams.microsoft.com/x" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.meetingUrl).toBeDefined();
  });

  it("accepts empty, http:// and https:// meetingUrl", () => {
    expect(validateEventInput({ ...base, meetingUrl: "" }).ok).toBe(true);
    expect(validateEventInput({ ...base, meetingUrl: undefined }).ok).toBe(true);
    expect(validateEventInput({ ...base, meetingUrl: "http://example.com/x" }).ok).toBe(true);
    expect(validateEventInput({ ...base, meetingUrl: "https://example.com/x" }).ok).toBe(true);
  });

  it("accepts titles with apostrophes and quotes", () => {
    expect(validateEventInput({ ...base, title: `O'Neil "Q4"` }).ok).toBe(true);
  });
});
