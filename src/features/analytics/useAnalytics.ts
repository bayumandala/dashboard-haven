import { useQuery } from "@tanstack/react-query";
import { listAnalyticsData, type AnalyticsData } from "../../db/repos/analyticsRepo";
import { toLocalDate } from "../../lib/dates";
import {
  buildDailyMitSeries,
  buildHabitConsistencySeries,
  computeEnergyFocusCorrelation,
  type DailyMitPoint,
  type EnergyFocusCorrelation,
  type HabitConsistencyPoint,
} from "../../lib/analyticsMath";
import type { LocalDate } from "../../types/domain";

export interface AnalyticsViewData extends AnalyticsData {
  mitSeries: DailyMitPoint[];
  habitSeries: HabitConsistencyPoint[];
  correlation: EnergyFocusCorrelation;
  habitConsistency30: number | null;
  mitPct30: number | null;
  totalFocusMinutes30: number;
  weeklyFocusMinutes: number;
  avgEnergy: number | null;
  avgFocus: number | null;
  isEmpty: boolean;
}

function avg(scores: Array<number | null>): number | null {
  const values = scores.filter((s): s is number => s !== null);
  return values.length === 0
    ? null
    : Math.round((values.reduce((sum, v) => sum + v, 0) / values.length) * 10) / 10;
}

export function useAnalytics(today: LocalDate) {
  return useQuery({
    queryKey: ["analytics", today] as const,
    queryFn: async (): Promise<AnalyticsViewData> => {
      const data = await listAnalyticsData(today);
      const mitSeries = buildDailyMitSeries(data.dates, data.tasks);
      const habitSeries = buildHabitConsistencySeries(data.dates, data.habits, data.habitLogs);
      const correlation = computeEnergyFocusCorrelation(data.reviews, mitSeries);

      const habitPcts = habitSeries
        .map((point) => point.pct)
        .filter((pct): pct is number => pct !== null);
      const habitConsistency30 =
        habitPcts.length === 0
          ? null
          : Math.round(habitPcts.reduce((sum, v) => sum + v, 0) / habitPcts.length);

      const totalMit = mitSeries.reduce((sum, point) => sum + point.total, 0);
      const doneMit = mitSeries.reduce((sum, point) => sum + point.done, 0);
      const mitPct30 = totalMit === 0 ? null : Math.round((doneMit / totalMit) * 100);

      const totalFocusMinutes30 = data.focusSessions.reduce(
        (sum, session) => sum + session.actualMinutes,
        0,
      );
      const weekDates = new Set(data.dates.slice(-7));
      const weeklyFocusMinutes = data.focusSessions
        .filter((session) => weekDates.has(toLocalDate(new Date(session.startedAt))))
        .reduce((sum, session) => sum + session.actualMinutes, 0);

      return {
        ...data,
        mitSeries,
        habitSeries,
        correlation,
        habitConsistency30,
        mitPct30,
        totalFocusMinutes30,
        weeklyFocusMinutes,
        avgEnergy: avg(data.reviews.map((r) => r.energyScore)),
        avgFocus: avg(data.reviews.map((r) => r.focusScore)),
        isEmpty:
          data.tasks.length === 0 &&
          data.focusSessions.length === 0 &&
          data.habits.length === 0 &&
          data.reviews.length === 0,
      };
    },
  });
}
