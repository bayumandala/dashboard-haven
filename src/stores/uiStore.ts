import { create } from "zustand";
import type { TabId } from "../app/tabs";

export interface UiState {
  activeTab: TabId;
  focusMode: boolean;
  setTab: (id: TabId) => void;
  toggleFocusMode: () => void;
}

export const useUiStore = create<UiState>((set) => ({
  activeTab: "home",
  focusMode: false,
  setTab: (id) => set({ activeTab: id }),
  toggleFocusMode: () => set((s) => ({ focusMode: !s.focusMode })),
}));
