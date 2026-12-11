import { useQuery } from "@tanstack/react-query";
import { qk } from "../../app/queryClient";
import { listEventStartsInRange } from "../../db/repos/eventsRepo";
import { addDays, localDayBoundsUtc, toLocalDate } from "../../lib/dates";
import { buildMonthGrid } from "../../lib/monthGrid";
import type { LocalDate } from "../../types/domain";

export function useMonthEventDays(ym: string) {
  return useQuery({
    queryKey: qk.eventsMonth(ym),
    queryFn: async (): Promise<Set<LocalDate>> => {
      const [yearText, monthText] = ym.split("-");
      const year = Number(yearText);
      const month0 = Number(monthText) - 1;
      const grid = buildMonthGrid(year, month0);
      const first = grid[0]?.date as LocalDate;
      const last = grid[41]?.date as LocalDate;
      const { startUtc } = localDayBoundsUtc(first);
      const { endUtc } = localDayBoundsUtc(addDays(last, 1));
      const starts = await listEventStartsInRange(startUtc, endUtc);
      return new Set(starts.map((iso) => toLocalDate(new Date(iso))));
    },
  });
}
