import { create } from "zustand";
import { TABS, type TabId } from "../app/tabs";
import type { SettingsSectionId } from "../features/settings/sections";
import { todayLocal } from "../lib/dates";
import type { LocalDate } from "../types/domain";

export type NavDirection = -1 | 0 | 1;

function directionBetween(prev: TabId, next: TabId): NavDirection {
  const prevIndex = TABS.findIndex((t) => t.id === prev);
  const nextIndex = TABS.findIndex((t) => t.id === next);
  if (prevIndex < 0 || nextIndex < 0 || prevIndex === nextIndex) return 0;
  return nextIndex > prevIndex ? 1 : -1;
}

export interface UiState {
  activeTab: TabId;
  navDirection: NavDirection;
  focusMode: boolean;
  deep: boolean;
  extraPanel: boolean;
  setFocus: (mode: "normal" | "focus" | "deep") => void;
  settingsOpen: boolean;
  settingsSection: SettingsSectionId | null;
  selectedDate: LocalDate;
  supportingOpen: boolean;
  captureFocusNonce: number;
  summonedByHotkey: boolean;
  setTab: (id: TabId) => void;
  toggleFocusMode: () => void;
  openSettings: (section?: SettingsSectionId) => void;
  closeSettings: () => void;
  setSupportingOpen: (open: boolean) => void;
  setSelectedDate: (d: LocalDate) => void;
  requestCaptureFocus: (source: "ctrl-k" | "hotkey") => void;
  clearSummon: () => void;
}

export const useUiStore = create<UiState>((set) => ({
  activeTab: "home",
  navDirection: 0,
  focusMode: false,
  deep: false,
  extraPanel: false,
  setFocus: (mode) => set({ focusMode: mode !== "normal", deep: mode === "deep" }),
  settingsOpen: false,
  settingsSection: null,
  selectedDate: todayLocal(),
  supportingOpen: true,
  captureFocusNonce: 0,
  summonedByHotkey: false,
  requestCaptureFocus: (source) =>
    set((s) => ({
      captureFocusNonce: s.captureFocusNonce + 1,
      summonedByHotkey: source === "hotkey",
      navDirection: directionBetween(s.activeTab, "home"),
      activeTab: "home",
    })),
  clearSummon: () => set({ summonedByHotkey: false }),
  setSupportingOpen: (open) => set({ supportingOpen: open }),
  setSelectedDate: (d) => set({ selectedDate: d }),
  setTab: (id) =>
    set((s) => ({ activeTab: id, navDirection: directionBetween(s.activeTab, id) })),
  toggleFocusMode: () => set((s) => ({ focusMode: !s.focusMode, deep: false })),
  openSettings: (section) =>
    set((s) => ({ settingsOpen: true, settingsSection: section ?? s.settingsSection })),
  closeSettings: () => set({ settingsOpen: false }),
}));
