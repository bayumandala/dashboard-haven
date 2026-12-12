import { describe, expect, it } from "vitest";
import { buildMonthGrid, WEEKDAY_LABELS_ID } from "./monthGrid";

describe("buildMonthGrid", () => {
  it("returns 42 Monday-start cells for December 2026", () => {
    const grid = buildMonthGrid(2026, 11);
    expect(grid).toHaveLength(42);
    expect(grid[0]?.date).toBe("2026-11-30");
    expect(grid[1]?.date).toBe("2026-12-01");
    expect(grid[1]?.inMonth).toBe(true);
    expect(grid[41]?.date).toBe("2027-01-10");
  });

  it("starts February 2026 grid on Monday 2026-01-26, Feb 1 in last column", () => {
    const grid = buildMonthGrid(2026, 1);
    expect(grid).toHaveLength(42);
    expect(grid[0]?.date).toBe("2026-01-26");
    expect(grid[0]?.inMonth).toBe(false);
    expect(grid[6]?.date).toBe("2026-02-01");
    expect(grid[6]?.inMonth).toBe(true);
  });

  it("marks leading/trailing days as out of month", () => {
    const grid = buildMonthGrid(2026, 11);
    expect(grid[0]?.inMonth).toBe(false);
    expect(grid[41]?.inMonth).toBe(false);
  });

  it("exposes Indonesian weekday labels starting Monday", () => {
    expect([...WEEKDAY_LABELS_ID]).toEqual(["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"]);
  });
});
