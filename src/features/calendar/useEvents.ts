import { useMutation, useQuery } from "@tanstack/react-query";
import { invalidate, qk } from "../../app/queryClient";
import {
  createLocalEvent,
  listEventStartsInRange,
  listEventsInRange,
  softDeleteLocalEvent,
  updateLocalEvent,
} from "../../db/repos/eventsRepo";
import { addDays, localDayBoundsUtc, toLocalDate } from "../../lib/dates";
import type { LocalEventInput } from "../../lib/validation";
import { buildMonthGrid } from "../../lib/monthGrid";
import type { CalendarEvent, ID, LocalDate } from "../../types/domain";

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

export function useAgenda(selectedDate: LocalDate) {
  return useQuery({
    queryKey: qk.eventsAgenda(selectedDate),
    queryFn: async (): Promise<Map<LocalDate, CalendarEvent[]>> => {
      const fromIso = localDayBoundsUtc(selectedDate).startUtc;
      const toIso = localDayBoundsUtc(addDays(selectedDate, 7)).startUtc;
      const events = await listEventsInRange(fromIso, toIso);
      const grouped = new Map<LocalDate, CalendarEvent[]>();
      for (const ev of events) {
        const day = toLocalDate(new Date(ev.startTime));
        const list = grouped.get(day);
        if (list) list.push(ev);
        else grouped.set(day, [ev]);
      }
      return grouped;
    },
  });
}

export function useCreateLocalEvent() {
  return useMutation({
    mutationFn: (input: LocalEventInput) => createLocalEvent(input),
    onSuccess: () => invalidate.events(),
  });
}

export function useUpdateLocalEvent() {
  return useMutation({
    mutationFn: ({ id, input }: { id: ID; input: LocalEventInput }) =>
      updateLocalEvent(id, input),
    onSuccess: () => invalidate.events(),
  });
}

export function useDeleteLocalEvent() {
  return useMutation({
    mutationFn: (id: ID) => softDeleteLocalEvent(id),
    onSuccess: () => invalidate.events(),
  });
}
