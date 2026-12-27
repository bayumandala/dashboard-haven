import { useEffect } from "react";
import { useWorkspace } from "../../stores/workspace";
import { toast } from "sonner";
import { listEventsInRange } from "../../db/repos/eventsRepo";
import { listTodayRows } from "../../db/repos/tasksRepo";
import { useToday } from "../../hooks/useToday";
import { addDays, localDayBoundsUtc } from "../../lib/dates";
import {
  findTaskDeadlineAlerts,
  findUpcomingAgendaAlerts,
  type ReminderAlert,
} from "../../lib/reminderAlerts";
import { useReminderStore } from "../../stores/reminderStore";
import { useUiStore } from "../../stores/uiStore";
import { playChime } from "../timer/chime";

const POLL_MS = 30_000;
const AGENDA_WINDOW_MINUTES = 15;

export function useReminderEngine(): void {
  const today = useToday();

  useEffect(() => {
    let cancelled = false;

    async function checkReminders(): Promise<void> {
      try {
        const { startUtc } = localDayBoundsUtc(today);
        const { startUtc: tomorrowStartUtc } = localDayBoundsUtc(addDays(today, 1));
        const [events, tasks] = await Promise.all([
          listEventsInRange(startUtc, tomorrowStartUtc),
          listTodayRows(today),
        ]);
        if (cancelled) return;

        const nowMs = Date.now();
        const agendaAlerts = findUpcomingAgendaAlerts(events, nowMs, AGENDA_WINDOW_MINUTES);
        const taskAlerts = findTaskDeadlineAlerts(tasks, today);
        const allAlerts: ReminderAlert[] = [...agendaAlerts, ...taskAlerts];

        const store = useReminderStore.getState();
        store.syncAlerts(allAlerts);

        const fresh = allAlerts.filter(
          (a) => !(useWorkspace.getState().quiet && useUiStore.getState().activeTab === "home" && useUiStore.getState().focusMode && a.kind !== "agenda_soon") && (store.snoozedUntil[a.id] ?? 0) <= Date.now() && !store.notifiedIds.has(a.id) && !store.dismissedIds.has(a.id),
        );
        if (fresh.length === 0) return;

        store.markNotified(fresh.map((a) => a.id));
        playChime();

        const setTab = useUiStore.getState().setTab;
        const freshAgenda = fresh.filter((a) => a.kind === "agenda_soon");
        const freshTasks = fresh.filter((a) => a.kind !== "agenda_soon");

        for (const alert of freshAgenda) {
          toast.info(`Agenda segera dimulai: ${alert.title}`, {
            description: alert.detail,
            duration: 8000,
            action: {
              label: "Kalender",
              onClick: () => setTab("calendar"),
            },
          });
        }

        if (freshTasks.length > 0 && freshTasks.length <= 2) {
          for (const alert of freshTasks) {
            toast.warning(`Deadline tugas: ${alert.title}`, {
              description: alert.detail,
              duration: 8000,
              action: {
                label: "Lihat",
                onClick: () => setTab("tasks"),
              },
            });
          }
        } else if (freshTasks.length > 2) {
          const preview = freshTasks
            .slice(0, 2)
            .map((t) => t.title)
            .join(", ");
          toast.warning(`${freshTasks.length} tugas perlu perhatian deadline`, {
            description: `${preview}, dan ${freshTasks.length - 2} lainnya`,
            duration: 8000,
            action: {
              label: "Lihat Tugas",
              onClick: () => setTab("tasks"),
            },
          });
        }
      } catch {
        // Polling reminder tidak boleh mengganggu alur utama aplikasi.
      }
    }

    void checkReminders();
    const timer = setInterval(() => void checkReminders(), POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [today]);
}
