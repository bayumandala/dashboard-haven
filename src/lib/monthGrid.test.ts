import { describe, expect, it } from "vitest";
import { buildMonthGrid, WEEKDAY_LABELS_ID } from "./monthGrid";

describe("buildMonthGrid", () => {
  it("returns 42 Sunday-start cells for December 2026", () => {
    const grid = buildMonthGrid(2026, 11);
    expect(grid).toHaveLength(42);
    expect(grid[0]?.date).toBe("2026-11-29");
    expect(grid[2]?.date).toBe("2026-12-01");
    expect(grid[2]?.inMonth).toBe(true);
    expect(grid[41]?.date).toBe("2027-01-09");
  });

  it("starts February 2026 on Sunday 2026-02-01", () => {
    const grid = buildMonthGrid(2026, 1);
    expect(grid).toHaveLength(42);
    expect(grid[0]?.date).toBe("2026-02-01");
    expect(grid[0]?.inMonth).toBe(true);
  });

  it("marks leading/trailing days as out of month", () => {
    const grid = buildMonthGrid(2026, 11);
    expect(grid[0]?.inMonth).toBe(false);
    expect(grid[41]?.inMonth).toBe(false);
  });

  it("exposes Indonesian weekday labels starting Sunday", () => {
    expect([...WEEKDAY_LABELS_ID]).toEqual(["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"]);
  });
});
