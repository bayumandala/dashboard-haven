import { describe, expect, it } from "vitest";
import { shouldFillLeftover } from "./useNearFullFill";

describe("shouldFillLeftover", () => {
  it("true bila sisa kurang dari 10% total kontainer", () => {
    expect(shouldFillLeftover(35, 400)).toBe(true);
    expect(shouldFillLeftover(0, 400)).toBe(true);
  });

  it("false bila sisa tepat 10% atau lebih", () => {
    expect(shouldFillLeftover(40, 400)).toBe(false);
    expect(shouldFillLeftover(120, 400)).toBe(false);
  });

  it("true bila natural melebihi space (sisa negatif, kartu memang terpotong penuh)", () => {
    expect(shouldFillLeftover(-50, 400)).toBe(true);
  });

  it("false bila total kontainer tidak valid", () => {
    expect(shouldFillLeftover(10, 0)).toBe(false);
    expect(shouldFillLeftover(10, -5)).toBe(false);
  });
});
