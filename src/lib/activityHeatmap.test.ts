import { describe, expect, it } from "vitest";
import type { ActivityHeatmapDay } from "../types/ipc";
import {
  buildHeatmapGrid,
  computeActivityScore,
  computeLevelThresholds,
  computeScoreLevel,
  taskRunMatchesDate,
  toLocalDateKey,
} from "./activityHeatmap";

function makeDay(partial: Partial<ActivityHeatmapDay>): ActivityHeatmapDay {
  return {
    date: "2026-12-16",
    opencodeMessages: 0,
    opencodeTokens: 0,
    opencodeCost: 0,
    havenTasks: 0,
    agySteps: 0,
    agyFallbackUsed: false,
    ...partial,
  };
}

// Rabu, 16 Desember 2026. Senin minggu berjalan = 2026-12-14.
const TODAY = new Date(2026, 11, 16, 12, 0, 0);

describe("computeActivityScore", () => {
  const day = makeDay({
    havenTasks: 2,
    opencodeMessages: 5,
    agySteps: 4,
  });

  it("menjumlahkan bobot Haven x10 + OpenCode x1 + AGY x0.5 untuk filter all", () => {
    expect(computeActivityScore(day, "all")).toBe(27);
  });

  it("memakai bobot tunggal per filter", () => {
    expect(computeActivityScore(day, "haven")).toBe(20);
    expect(computeActivityScore(day, "opencode")).toBe(5);
    expect(computeActivityScore(day, "agy")).toBe(2);
  });

  it("meng-clamp nilai negatif ke 0", () => {
    expect(
      computeActivityScore(
        makeDay({ havenTasks: -3, opencodeMessages: 5, agySteps: -2 }),
        "all",
      ),
    ).toBe(5);
    expect(computeActivityScore(makeDay({ havenTasks: -1 }), "haven")).toBe(0);
    expect(
      computeActivityScore(
        makeDay({ havenTasks: -2, opencodeMessages: -1, agySteps: -4 }),
        "all",
      ),
    ).toBe(0);
  });

  it("memperlakukan NaN sebagai 0", () => {
    expect(
      computeActivityScore(
        makeDay({ havenTasks: 1, opencodeMessages: Number.NaN }),
        "all",
      ),
    ).toBe(10);
  });
});

describe("computeLevelThresholds & computeScoreLevel", () => {
  it("skor 0 selalu level 0", () => {
    expect(computeScoreLevel(0, [10, 30, 75])).toBe(0);
    expect(computeScoreLevel(-5, [10, 30, 75])).toBe(0);
  });

  it("memakai ambang fallback lantai minimum saat hari aktif < 4", () => {
    expect(computeLevelThresholds([5, 6, 7], "all")).toEqual([10, 30, 75]);
    expect(computeLevelThresholds([], "haven")).toEqual([10, 30, 60]);
    expect(computeLevelThresholds([1, 2, 3], "opencode")).toEqual([10, 30, 80]);
    expect(computeLevelThresholds([1], "agy")).toEqual([10, 30, 75]);

    // Skor kecil tidak boleh langsung mentok level 4.
    expect(computeScoreLevel(5, computeLevelThresholds([5, 6, 7], "all"))).toBe(1);
  });

  it("menerapkan lantai minimum walau semua hari aktif bernilai kecil", () => {
    const thresholds = computeLevelThresholds([1, 2, 3, 4, 5], "all");
    expect(thresholds).toEqual([10, 30, 75]);
    expect(computeScoreLevel(5, thresholds)).toBe(1);
  });

  it("memakai kuartil adaptif P25/P50/P75 saat hari aktif >= 4", () => {
    const thresholds = computeLevelThresholds([5, 30, 60, 100, 200, 400], "all");
    // P25 = 37.5, P50 = 80, P75 = 175.
    expect(thresholds).toEqual([37.5, 80, 175]);
    expect(computeScoreLevel(20, thresholds)).toBe(1);
    expect(computeScoreLevel(50, thresholds)).toBe(2);
    expect(computeScoreLevel(100, thresholds)).toBe(3);
    expect(computeScoreLevel(250, thresholds)).toBe(4);
  });

  it("menjaga ambang monoton naik", () => {
    const [t1, t2, t3] = computeLevelThresholds([10, 10, 10, 10], "all");
    expect(t1).toBeLessThanOrEqual(t2);
    expect(t2).toBeLessThanOrEqual(t3);
  });
});

describe("buildHeatmapGrid", () => {
  it("menghasilkan kolom mingguan 7 sel Senin..Minggu sesuai weekCount", () => {
    const grid = buildHeatmapGrid([], "all", 3, TODAY);
    expect(grid.weeks).toHaveLength(3);
    for (const column of grid.weeks) {
      expect(column).toHaveLength(7);
    }
    expect(grid.weeks[0]?.[0]?.date).toBe("2026-11-30");
    expect(grid.weeks[0]?.[6]?.date).toBe("2026-12-06");
    expect(grid.weeks[2]?.[0]?.date).toBe("2026-12-14");
    expect(grid.weeks[2]?.[6]?.date).toBe("2026-12-20");
  });

  it("meng-clamp weekCount ke rentang 1..52", () => {
    expect(buildHeatmapGrid([], "all", 0, TODAY).weeks).toHaveLength(1);
    expect(buildHeatmapGrid([], "all", -5, TODAY).weeks).toHaveLength(1);
    expect(buildHeatmapGrid([], "all", 100, TODAY).weeks).toHaveLength(52);
  });

  it("menandai sel setelah today sebagai inFuture dengan level 0", () => {
    const grid = buildHeatmapGrid(
      [makeDay({ date: "2026-12-17", havenTasks: 5 })],
      "all",
      3,
      TODAY,
    );
    const cells = grid.weeks.flat();
    const todayCell = cells.find((cell) => cell.date === "2026-12-16");
    expect(todayCell?.inFuture).toBe(false);

    for (const date of ["2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"]) {
      const cell = cells.find((c) => c.date === date);
      expect(cell?.inFuture).toBe(true);
      expect(cell?.level).toBe(0);
      expect(cell?.score).toBe(0);
    }
  });

  it("menghitung currentStreak hari beruntun yang berakhir hari ini", () => {
    const days = [
      makeDay({ date: "2026-12-14", havenTasks: 1 }),
      makeDay({ date: "2026-12-15", havenTasks: 1 }),
      makeDay({ date: "2026-12-16", havenTasks: 1 }),
      makeDay({ date: "2026-12-12", havenTasks: 1 }),
    ];
    const grid = buildHeatmapGrid(days, "all", 3, TODAY);
    expect(grid.currentStreak).toBe(3);
    expect(grid.activeDays).toBe(4);
    expect(grid.totalScore).toBe(40);
  });

  it("menghitung currentStreak dari kemarin saat hari ini belum aktif", () => {
    const days = [
      makeDay({ date: "2026-12-14", havenTasks: 1 }),
      makeDay({ date: "2026-12-15", havenTasks: 1 }),
    ];
    const grid = buildHeatmapGrid(days, "all", 3, TODAY);
    expect(grid.currentStreak).toBe(2);
    expect(grid.activeDays).toBe(2);
  });

  it("currentStreak tidak terpotong ketika lebih panjang dari weekCount yang tampil", () => {
    const days = [
      makeDay({ date: "2026-12-12", havenTasks: 1 }),
      makeDay({ date: "2026-12-13", havenTasks: 1 }),
      makeDay({ date: "2026-12-14", havenTasks: 1 }),
      makeDay({ date: "2026-12-15", havenTasks: 1 }),
      makeDay({ date: "2026-12-16", havenTasks: 1 }),
    ];
    // weekCount = 1 hanya menampilkan 14-20 Des, tapi streak 5 hari tetap utuh.
    const grid = buildHeatmapGrid(days, "all", 1, TODAY);
    expect(grid.activeDays).toBe(3);
    expect(grid.currentStreak).toBe(5);
  });

  it("memotong dari kanan sehingga grid selalu berakhir di minggu today", () => {
    const short = buildHeatmapGrid([], "all", 12, TODAY);
    const long = buildHeatmapGrid([], "all", 26, TODAY);
    expect(short.weeks).toHaveLength(12);
    expect(long.weeks).toHaveLength(26);

    const shortLast = short.weeks[short.weeks.length - 1];
    const longLast = long.weeks[long.weeks.length - 1];
    expect(shortLast).toEqual(longLast);
    expect(shortLast?.[6]?.date).toBe("2026-12-20");
    expect(longLast?.[6]?.date).toBe("2026-12-20");
    expect(shortLast?.some((cell) => cell.date === "2026-12-16")).toBe(true);
  });

  it("membuat label bulan singkat bahasa Indonesia", () => {
    const grid = buildHeatmapGrid([], "all", 26, TODAY);
    expect(grid.monthLabels.length).toBeGreaterThan(0);
    for (const label of grid.monthLabels) {
      expect(["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"]).toContain(label.label);
      expect(label.weekIndex).toBeGreaterThanOrEqual(0);
      expect(label.weekIndex).toBeLessThan(grid.weeks.length);
    }
  });
});

describe("taskRunMatchesDate", () => {
  const key = toLocalDateKey(new Date(2026, 11, 14, 10, 0, 0).getTime());

  it("mencocokkan finishedAt ke tanggal lokal", () => {
    expect(key).toBe("2026-12-14");
    expect(
      taskRunMatchesDate(
        {
          finishedAt: new Date(2026, 11, 14, 10, 0, 0).toISOString(),
          startedAt: null,
        },
        "2026-12-14",
      ),
    ).toBe(true);
  });

  it("fallback ke startedAt saat finishedAt null", () => {
    expect(
      taskRunMatchesDate(
        {
          finishedAt: null,
          startedAt: new Date(2026, 11, 14, 8, 0, 0).toISOString(),
        },
        "2026-12-14",
      ),
    ).toBe(true);
  });

  it("mengembalikan false untuk tanggal berbeda", () => {
    expect(
      taskRunMatchesDate(
        {
          finishedAt: new Date(2026, 11, 14, 10, 0, 0).toISOString(),
          startedAt: null,
        },
        "2026-12-13",
      ),
    ).toBe(false);
  });

  it("dateKey null selalu true", () => {
    expect(taskRunMatchesDate({ finishedAt: null, startedAt: null }, null)).toBe(
      true,
    );
  });
});
