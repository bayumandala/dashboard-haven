import type { CalendarEvent, LocalDate, Task } from "../types/domain";

export type ReminderAlertKind = "agenda_soon" | "task_due_today" | "task_overdue";

export interface ReminderAlert {
  id: string;
  kind: ReminderAlertKind;
  title: string;
  detail: string;
  targetTab: "calendar" | "tasks";
  minutesLeft?: number;
}

const pad2 = (n: number): string => String(n).padStart(2, "0");

function formatClock(iso: string): string {
  const d = new Date(iso);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function findUpcomingAgendaAlerts(
  events: CalendarEvent[],
  nowMs: number,
  windowMinutes = 15,
): ReminderAlert[] {
  const windowMs = windowMinutes * 60_000;
  const alerts: ReminderAlert[] = [];

  for (const event of events) {
    if (event.isAllDay || event.responseStatus === "declined") continue;
    const startMs = new Date(event.startTime).getTime();
    if (Number.isNaN(startMs)) continue;
    const diffMs = startMs - nowMs;
    if (diffMs <= 0 || diffMs > windowMs) continue;
    const minutesLeft = Math.max(1, Math.ceil(diffMs / 60_000));
    alerts.push({
      id: `agenda:${event.id}:${event.startTime}`,
      kind: "agenda_soon",
      title: event.title,
      detail: `Mulai dalam ${minutesLeft} menit (${formatClock(event.startTime)})`,
      targetTab: "calendar",
      minutesLeft,
    });
  }

  return alerts.sort((a, b) => (a.minutesLeft ?? 0) - (b.minutesLeft ?? 0));
}

export function findTaskDeadlineAlerts(
  tasks: Pick<Task, "id" | "title" | "dueDate" | "isDone">[],
  today: LocalDate,
): ReminderAlert[] {
  const alerts: ReminderAlert[] = [];

  for (const task of tasks) {
    if (task.isDone || !task.dueDate || task.dueDate > today) continue;
    const isOverdue = task.dueDate < today;
    alerts.push({
      id: `task:${task.id}:${today}:${isOverdue ? "overdue" : "today"}`,
      kind: isOverdue ? "task_overdue" : "task_due_today",
      title: task.title,
      detail: isOverdue ? `Overdue · tenggat ${task.dueDate}` : "Deadline hari ini",
      targetTab: "tasks",
    });
  }

  return alerts.sort((a, b) => {
    if (a.kind === b.kind) return a.title.localeCompare(b.title, "id");
    return a.kind === "task_overdue" ? -1 : 1;
  });
}
