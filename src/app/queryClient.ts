import { QueryClient } from "@tanstack/react-query";
import type { EmailCategory, ID, LocalDate } from "../types/domain";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: Infinity,
      refetchOnWindowFocus: false,
      retry: 0,
    },
  },
});

export const qk = {
  eventsMonth: (ym: string) => ["events", "month", ym] as const,
  eventsAgenda: (from: LocalDate) => ["events", "agenda", from] as const,
  eventLocations: ["events", "locations"] as const,
  tasksToday: (d: LocalDate) => ["tasks", "today", d] as const,
  projectCards: (f: "Kerja" | "Pribadi" | "Semua") => ["projects", "cards", f] as const,
  projectTasks: (id: ID) => ["projects", "tasks", id] as const,
  reminders: (d: LocalDate) => ["reminders", d] as const,
  habitsToday: (d: LocalDate) => ["habits", "today", d] as const,
  habitConsistency: (d: LocalDate) => ["habits", "consistency", d] as const,
  habitStreaks: (d: LocalDate) => ["habits", "streaks", d] as const,
  reviewPrevious: (d: LocalDate) => ["reviews", "previous", d] as const,
  review: (d: LocalDate) => ["reviews", "day", d] as const,
  setting: (key: string) => ["settings", key] as const,
  dbHealth: ["dbHealth"] as const,
  syncSources: ["sync-sources"] as const,
  emailDigests: (cat: EmailCategory | "Semua") => ["emails", "digests", cat] as const,
};

function inv(...keys: readonly (readonly unknown[])[]): void {
  for (const queryKey of keys) {
    void queryClient.invalidateQueries({ queryKey: [...queryKey] });
  }
}

export const invalidate = {
  tasks: () => inv(["tasks"], ["projects"], ["reminders"], ["analytics"]),
  projects: () => inv(["projects"], ["tasks"], ["reminders"]),
  events: () => inv(["events"]),
  habits: () => inv(["habits"], ["analytics"]),
  reviews: () => inv(["reviews"], ["analytics"]),
  settings: () => inv(["settings"]),
  sync: () => inv(["sync-sources"], ["settings"]),
  emails: () => inv(["emails"], ["reminders"]),
  all: () => {
    void queryClient.invalidateQueries();
  },
};
