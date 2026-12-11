import { create } from "zustand";
import type { TabId } from "../app/tabs";
import type { SettingsSectionId } from "../features/settings/sections";
import { todayLocal } from "../lib/dates";
import type { LocalDate } from "../types/domain";

export interface UiState {
  activeTab: TabId;
  focusMode: boolean;
  settingsOpen: boolean;
  settingsSection: SettingsSectionId | null;
  selectedDate: LocalDate;
  setTab: (id: TabId) => void;
  toggleFocusMode: () => void;
  openSettings: (section?: SettingsSectionId) => void;
  closeSettings: () => void;
  setSelectedDate: (d: LocalDate) => void;
}

export const useUiStore = create<UiState>((set) => ({
  activeTab: "home",
  focusMode: false,
  settingsOpen: false,
  settingsSection: null,
  selectedDate: todayLocal(),
  setSelectedDate: (d) => set({ selectedDate: d }),
  setTab: (id) => set({ activeTab: id }),
  toggleFocusMode: () => set((s) => ({ focusMode: !s.focusMode })),
  openSettings: (section) =>
    set((s) => ({ settingsOpen: true, settingsSection: section ?? s.settingsSection })),
  closeSettings: () => set({ settingsOpen: false }),
}));
