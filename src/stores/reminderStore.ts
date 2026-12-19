import { create } from "zustand";
import type { ReminderAlert } from "../lib/reminderAlerts";

interface ReminderState {
  alerts: ReminderAlert[];
  notifiedIds: Set<string>;
  dismissedIds: Set<string>;
  syncAlerts: (alerts: ReminderAlert[]) => void;
  markNotified: (ids: string[]) => void;
  dismissAlert: (id: string) => void;
}

export const useReminderStore = create<ReminderState>((set) => ({
  alerts: [],
  notifiedIds: new Set(),
  dismissedIds: new Set(),
  syncAlerts: (alerts) => set({ alerts }),
  markNotified: (ids) =>
    set((state) => {
      const next = new Set(state.notifiedIds);
      for (const id of ids) next.add(id);
      return { notifiedIds: next };
    }),
  dismissAlert: (id) =>
    set((state) => {
      const next = new Set(state.dismissedIds);
      next.add(id);
      return { dismissedIds: next };
    }),
}));
