import type { ComponentType } from "react";

export type TabId =
  | "home"
  | "calendar"
  | "tasks"
  | "projects"
  | "agent"
  | "habits"
  | "analytics"
  | "review";

export interface TabDef {
  id: TabId;
  label: string;
  milestone: "M1" | "M3";
  ready?: boolean;
  load: () => Promise<{ default: ComponentType }>;
}

export const TABS: TabDef[] = [
  { id: "home", label: "Beranda", milestone: "M1", ready: true, load: () => import("../features/home/HomePage") },
  { id: "calendar", label: "Kalender", milestone: "M3", ready: true, load: () => import("../features/calendar/CalendarPage") },
  { id: "tasks", label: "Tugas", milestone: "M3", ready: true, load: () => import("../features/tasks/TasksPage") },
  { id: "projects", label: "Proyek", milestone: "M3", ready: true, load: () => import("../features/projects/ProjectsPage") },
  { id: "agent", label: "Agen AI", milestone: "M3", ready: true, load: () => import("../features/agent/AgentPage") },
  { id: "habits", label: "Kebiasaan", milestone: "M3", ready: true, load: () => import("../features/habits/HabitsPage") },
  { id: "analytics", label: "Analitik", milestone: "M3", ready: true, load: () => import("../features/analytics/AnalyticsPage") },
  { id: "review", label: "Tinjauan harian", milestone: "M3", ready: true, load: () => import("../features/review/DailyReviewPage") },
];
