import { useUiStore, type NavDirection } from "../stores/uiStore";

export type { NavDirection };

/** Arah perpindahan tab terakhir: 1 ke kanan, -1 ke kiri, 0 saat pertama mount / tab sama. */
export function useNavigationDirection(): NavDirection {
  return useUiStore((s) => s.navDirection);
}
