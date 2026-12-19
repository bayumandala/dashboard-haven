import { describe, expect, it } from "vitest";
import type { CalendarEvent } from "../types/domain";
import { findTaskDeadlineAlerts, findUpcomingAgendaAlerts } from "./reminderAlerts";

function makeEvent(patch: Partial<CalendarEvent> & { id: string; startTime: string }): CalendarEvent {
  return {
    externalUid: null,
    source: "local",
    title: patch.id,
    location: null,
    meetingUrl: null,
    body: null,
    endTime: patch.startTime,
    isAllDay: false,
    responseStatus: "confirmed",
    lastSynced: null,
    ...patch,
  };
}

describe("findUpcomingAgendaAlerts", () => {
  const nowMs = new Date("2026-12-19T09:00:00.000Z").getTime();

  it("alerts for non-all-day non-declined events starting within 15 minutes", () => {
    const events = [
      makeEvent({ id: "past", startTime: "2026-12-19T08:59:00.000Z" }),
      makeEvent({ id: "soon-5", startTime: "2026-12-19T09:05:00.000Z" }),
      makeEvent({ id: "soon-15", startTime: "2026-12-19T09:15:00.000Z" }),
      makeEvent({ id: "too-far", startTime: "2026-12-19T09:16:00.000Z" }),
      makeEvent({ id: "allday", startTime: "2026-12-19T09:10:00.000Z", isAllDay: true }),
      makeEvent({ id: "declined", startTime: "2026-12-19T09:10:00.000Z", responseStatus: "declined" }),
    ];
    const alerts = findUpcomingAgendaAlerts(events, nowMs, 15);
    expect(alerts.map((a) => [a.title, a.minutesLeft])).toEqual([
      ["soon-5", 5],
      ["soon-15", 15],
    ]);
  });
});

describe("findTaskDeadlineAlerts", () => {
  it("alerts for open overdue and due-today tasks only", () => {
    const alerts = findTaskDeadlineAlerts(
      [
        { id: "1", title: "Overdue", dueDate: "2026-12-18", isDone: false },
        { id: "2", title: "Due Today", dueDate: "2026-12-19", isDone: false },
        { id: "3", title: "Done Today", dueDate: "2026-12-19", isDone: true },
        { id: "4", title: "Tomorrow", dueDate: "2026-12-20", isDone: false },
        { id: "5", title: "No Due", dueDate: null, isDone: false },
      ],
      "2026-12-19",
    );
    expect(alerts.map((a) => [a.title, a.kind])).toEqual([
      ["Overdue", "task_overdue"],
      ["Due Today", "task_due_today"],
    ]);
  });
});
