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
  captureFocusNonce: number;
  summonedByHotkey: boolean;
  setTab: (id: TabId) => void;
  toggleFocusMode: () => void;
  openSettings: (section?: SettingsSectionId) => void;
  closeSettings: () => void;
  setSelectedDate: (d: LocalDate) => void;
  requestCaptureFocus: (source: "ctrl-k" | "hotkey") => void;
  clearSummon: () => void;
}

export const useUiStore = create<UiState>((set) => ({
  activeTab: "home",
  focusMode: false,
  settingsOpen: false,
  settingsSection: null,
  selectedDate: todayLocal(),
  captureFocusNonce: 0,
  summonedByHotkey: false,
  requestCaptureFocus: (source) =>
    set((s) => ({
      captureFocusNonce: s.captureFocusNonce + 1,
      summonedByHotkey: source === "hotkey",
      activeTab: "home",
    })),
  clearSummon: () => set({ summonedByHotkey: false }),
  setSelectedDate: (d) => set({ selectedDate: d }),
  setTab: (id) => set({ activeTab: id }),
  toggleFocusMode: () => set((s) => ({ focusMode: !s.focusMode })),
  openSettings: (section) =>
    set((s) => ({ settingsOpen: true, settingsSection: section ?? s.settingsSection })),
  closeSettings: () => set({ settingsOpen: false }),
}));
