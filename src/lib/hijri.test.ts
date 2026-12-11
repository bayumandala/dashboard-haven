import { describe, expect, it } from "vitest";
import { hijriLabel } from "./hijri";

describe("hijriLabel", () => {
  it("labels 2026-12-09 with Hijri year 1448", () => {
    expect(hijriLabel("2026-12-09")).toMatch(/1448/);
  });
});
