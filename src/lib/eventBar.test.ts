import { describe, expect, it } from "vitest";
import { EVENT_BAR_CLASS, eventBarKind } from "./eventBar";

describe("eventBarKind", () => {
  it("maps local confirmed to local", () => {
    expect(eventBarKind("local", "confirmed")).toBe("local");
  });

  it("maps outlook confirmed to work-confirmed", () => {
    expect(eventBarKind("outlook", "confirmed")).toBe("work-confirmed");
  });

  it("maps outlook tentative to work-tentative", () => {
    expect(eventBarKind("outlook", "tentative")).toBe("work-tentative");
  });

  it("maps google confirmed to personal", () => {
    expect(eventBarKind("google", "confirmed")).toBe("personal");
  });

  it("maps declined for any source to declined", () => {
    expect(eventBarKind("local", "declined")).toBe("declined");
    expect(eventBarKind("outlook", "declined")).toBe("declined");
    expect(eventBarKind("google", "declined")).toBe("declined");
  });

  it("maps google tentative to personal", () => {
    expect(eventBarKind("google", "tentative")).toBe("personal");
  });
});

describe("EVENT_BAR_CLASS", () => {
  it("provides a class for every kind", () => {
    expect(EVENT_BAR_CLASS.local).toBe("bg-control-border");
    expect(EVENT_BAR_CLASS["work-confirmed"]).toBe("bg-sage-strong");
    expect(EVENT_BAR_CLASS["work-tentative"]).toContain("repeating-linear-gradient");
    expect(EVENT_BAR_CLASS.personal).toBe("bg-event-personal");
    expect(EVENT_BAR_CLASS.declined).not.toBe("");
  });
});
