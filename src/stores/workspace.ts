import { create } from "zustand";
import { persist } from "zustand/middleware";

export const panels = {
  calendar: "Kalender", agenda: "Agenda", tasks: "Tugas hari ini", email: "Rangkuman email",
  quota: "Kuota", projects: "Proyek", greeting: "Sapaan", reminders: "Pengingat",
  habits: "Kebiasaan", notes: "Catatan kecil",
};
export type Panel = keyof typeof panels;
export const groups: Panel[][] = [
  ["calendar", "agenda"], ["tasks", "email"], ["quota", "projects"], ["greeting", "reminders", "habits", "notes"],
];
interface Preferences {
  compact: boolean;
  texture: boolean;
  botanical: boolean;
  quiet: boolean;
  order: Panel[][];
  hidden: Panel[];
  collapsed: Panel[];
  pinned: string[];
  readEmails: string[];
}
export const useWorkspace = create<Preferences>()(persist<Preferences>(() => ({
  compact: false, texture: false, botanical: true, quiet: true,
  order: groups, hidden: [], collapsed: [], pinned: [], readEmails: [],
}), { name: "haven.workspace.v1" }));
