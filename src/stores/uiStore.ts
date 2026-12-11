import { create } from "zustand";
import type { TabId } from "../app/tabs";
import type { SettingsSectionId } from "../features/settings/sections";

export interface UiState {
  activeTab: TabId;
  focusMode: boolean;
  settingsOpen: boolean;
  settingsSection: SettingsSectionId | null;
  setTab: (id: TabId) => void;
  toggleFocusMode: () => void;
  openSettings: (section?: SettingsSectionId) => void;
  closeSettings: () => void;
}

export const useUiStore = create<UiState>((set) => ({
  activeTab: "home",
  focusMode: false,
  settingsOpen: false,
  settingsSection: null,
  setTab: (id) => set({ activeTab: id }),
  toggleFocusMode: () => set((s) => ({ focusMode: !s.focusMode })),
  openSettings: (section) =>
    set((s) => ({ settingsOpen: true, settingsSection: section ?? s.settingsSection })),
  closeSettings: () => set({ settingsOpen: false }),
}));
