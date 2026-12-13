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
  { id: "home", label: "Home", milestone: "M1", ready: true, load: () => import("../features/home/HomePage") },
  { id: "calendar", label: "Calendar", milestone: "M3", ready: true, load: () => import("../features/calendar/CalendarPage") },
  { id: "tasks", label: "Task", milestone: "M3", ready: true, load: () => import("../features/tasks/TasksPage") },
  { id: "projects", label: "Project", milestone: "M3", ready: true, load: () => import("../features/projects/ProjectsPage") },
  { id: "agent", label: "AI Agent", milestone: "M3", ready: true, load: () => import("../features/agent/AgentPage") },
  { id: "habits", label: "Habits", milestone: "M3", ready: true, load: () => import("../features/habits/HabitsPage") },
  { id: "analytics", label: "Analytics", milestone: "M3", ready: true, load: () => import("../features/analytics/AnalyticsPage") },
  { id: "review", label: "Daily Review", milestone: "M3", ready: true, load: () => import("../features/review/DailyReviewPage") },
];
