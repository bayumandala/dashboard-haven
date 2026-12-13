import { describe, expect, it } from "vitest";
import {
  EVENT_BAR_CLASS,
  EVENT_CAPSULE_CLASS,
  EVENT_SOURCE_DOT_CLASS,
  eventBarKind,
  pickEventDotSources,
} from "./eventBar";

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

describe("EVENT_SOURCE_DOT_CLASS", () => {
  it("colors each source", () => {
    expect(EVENT_SOURCE_DOT_CLASS.local).toBe("bg-sage-strong");
    expect(EVENT_SOURCE_DOT_CLASS.outlook).toBe("bg-outlook");
    expect(EVENT_SOURCE_DOT_CLASS.google).toBe("bg-google");
  });
});

describe("pickEventDotSources", () => {
  it("prioritizes one representative per source when events exceed max dots", () => {
    expect(
      pickEventDotSources(["outlook", "outlook", "outlook", "outlook", "google", "local"]),
    ).toEqual(["outlook", "google", "local"]);
  });

  it("fills remaining slots with extra events after representatives", () => {
    expect(pickEventDotSources(["local", "local", "outlook"])).toEqual([
      "local",
      "outlook",
      "local",
    ]);
  });

  it("caps repeated single-source events at max dots", () => {
    expect(pickEventDotSources(["google", "google", "google", "google"])).toEqual([
      "google",
      "google",
      "google",
    ]);
  });

  it("returns empty for no events", () => {
    expect(pickEventDotSources([])).toEqual([]);
  });
});

describe("EVENT_BAR_CLASS", () => {
  it("provides a class for every kind", () => {
    expect(EVENT_BAR_CLASS.local).toBe("bg-sage-strong");
    expect(EVENT_BAR_CLASS["work-confirmed"]).toBe("bg-outlook");
    expect(EVENT_BAR_CLASS["work-tentative"]).toContain("repeating-linear-gradient");
    expect(EVENT_BAR_CLASS["work-tentative"]).toContain("var(--color-outlook)");
    expect(EVENT_BAR_CLASS.personal).toBe("bg-google");
    expect(EVENT_BAR_CLASS.declined).not.toBe("");
  });
});

describe("EVENT_CAPSULE_CLASS", () => {
  it("shades each kind with its accent at soft opacity", () => {
    expect(EVENT_CAPSULE_CLASS.local).toBe("bg-sage-strong/15 hover:bg-sage-strong/25");
    expect(EVENT_CAPSULE_CLASS["work-confirmed"]).toBe("bg-outlook/25 hover:bg-outlook/35");
    expect(EVENT_CAPSULE_CLASS["work-tentative"]).toBe("bg-outlook/15 hover:bg-outlook/25");
    expect(EVENT_CAPSULE_CLASS.personal).toBe("bg-google/25 hover:bg-google/35");
    expect(EVENT_CAPSULE_CLASS.declined).toBe("bg-control-border/25 hover:bg-control-border/35");
  });
});
