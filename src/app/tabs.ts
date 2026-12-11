import type { ComponentType } from "react";

export type TabId =
  | "home"
  | "analytics"
  | "calendar"
  | "tasks"
  | "projects"
  | "habits"
  | "review";

export interface TabDef {
  id: TabId;
  label: string;
  milestone: "M1" | "M3";
  load: () => Promise<{ default: ComponentType }>;
}

export const TABS: TabDef[] = [
  { id: "home", label: "Home", milestone: "M1", load: () => import("../features/home/HomePage") },
  { id: "analytics", label: "Analytics", milestone: "M3", load: () => import("../components/layout/PlaceholderTab") },
  { id: "calendar", label: "Calendar", milestone: "M3", load: () => import("../components/layout/PlaceholderTab") },
  { id: "tasks", label: "Tasks", milestone: "M3", load: () => import("../components/layout/PlaceholderTab") },
  { id: "projects", label: "Projects", milestone: "M3", load: () => import("../components/layout/PlaceholderTab") },
  { id: "habits", label: "Habits", milestone: "M3", load: () => import("../components/layout/PlaceholderTab") },
  { id: "review", label: "Daily Review", milestone: "M3", load: () => import("../components/layout/PlaceholderTab") },
];
