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
  ready?: boolean;
  load: () => Promise<{ default: ComponentType }>;
}

export const TABS: TabDef[] = [
  { id: "home", label: "Home", milestone: "M1", ready: true, load: () => import("../features/home/HomePage") },
  { id: "analytics", label: "Analytics", milestone: "M3", ready: true, load: () => import("../features/analytics/AnalyticsPage") },
  { id: "calendar", label: "Calendar", milestone: "M3", ready: true, load: () => import("../features/calendar/CalendarPage") },
  { id: "tasks", label: "Tasks", milestone: "M3", ready: true, load: () => import("../features/tasks/TasksPage") },
  { id: "projects", label: "Projects", milestone: "M3", ready: true, load: () => import("../features/projects/ProjectsPage") },
  { id: "habits", label: "Habits", milestone: "M3", ready: true, load: () => import("../features/habits/HabitsPage") },
  { id: "review", label: "Daily Review", milestone: "M3", ready: true, load: () => import("../features/review/DailyReviewPage") },
];
