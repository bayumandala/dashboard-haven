import { useState } from "react";
import { Bell, CalendarClock, Clock, X } from "lucide-react";
import {
  ReminderRows,
  scrollToEmailDigest,
  scrollToSupportingTasks,
} from "../../features/reminders/ReminderHub";
import { useReminders } from "../../features/reminders/useReminders";
import { useToday } from "../../hooks/useToday";
import { cn } from "../../lib/cn";
import { useReminderStore } from "../../stores/reminderStore";
import { useUiStore } from "../../stores/uiStore";
import { IconButton } from "../ui/IconButton";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/Popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/Tooltip";

export function NotificationBell() {
  const today = useToday();
  const { data, isPending, isError } = useReminders(today);
  const alerts = useReminderStore((s) => s.alerts);
  const dismissedIds = useReminderStore((s) => s.dismissedIds);
  const dismissAlert = useReminderStore((s) => s.dismissAlert);
  const setTab = useUiStore((s) => s.setTab);
  const setSupportingOpen = useUiStore((s) => s.setSupportingOpen);
  const [open, setOpen] = useState(false);

  const { snooze, snoozedUntil } = useReminderStore();
  const activeAlerts = alerts.filter(a => !dismissedIds.has(a.id) && (snoozedUntil[a.id] ?? 0) <= Date.now())
    .sort((a,b) => (a.minutesLeft ?? Infinity) - (b.minutesLeft ?? Infinity));
  const counts = data ?? { overdue: 0, dueThisWeek: 0, actionEmails: 0, riskyProjects: 0 };
  const extraAlertCount = activeAlerts.filter((a) => a.kind !== "task_overdue").length;
  const badge = counts.overdue + counts.actionEmails + extraAlertCount;

  function openSupporting(): void {
    setOpen(false);
    setTab("home");
    setSupportingOpen(true);
    scrollToSupportingTasks();
  }

  function openEmailDigest(): void {
    setOpen(false);
    setTab("home");
    scrollToEmailDigest();
  }

  return (
    <Tooltip>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <TooltipTrigger asChild>
            <IconButton aria-label={badge > 0 ? `Notifikasi, ${badge} perlu perhatian` : "Notifikasi"}>
              <Bell size={18} aria-hidden />
              {badge > 0 ? (
                <span
                  aria-hidden
                  className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-xs text-cream tabular-nums"
                >
                  {badge > 9 ? "9+" : badge}
                </span>
              ) : null}
            </IconButton>
          </TooltipTrigger>
        </PopoverTrigger>
        <PopoverContent className={cn(activeAlerts.length > 0 ? "w-80" : "w-56")}>
          <h2 className="mb-3 font-display text-sm font-semibold text-forest">Notifikasi</h2>
          {activeAlerts.length > 0 ? (
            <div className="mb-3 flex flex-col gap-1.5 border-b border-sand pb-3">
              <p className="text-[11px] font-semibold tracking-wider uppercase text-forest-muted">
                Pengingat Aktif ({activeAlerts.length})
              </p>
              <div className="flex max-h-48 flex-col gap-1 overflow-y-auto pr-0.5">
                {activeAlerts.map((alert) => (
                  <div
                    key={alert.id}
                    className={cn(
                      "flex items-start gap-2 rounded-[var(--radius-control)] px-2 py-1.5 text-left",
                      alert.kind === "task_overdue"
                        ? "bg-danger-soft/50"
                        : alert.kind === "agenda_soon"
                          ? "bg-sage-soft/35"
                          : "bg-warn-soft/50",
                    )}
                  >
                    {alert.kind === "agenda_soon" ? (
                      <Clock size={14} aria-hidden className="mt-0.5 shrink-0 text-sage-strong" />
                    ) : (
                      <CalendarClock
                        size={14}
                        aria-hidden
                        className={cn(
                          "mt-0.5 shrink-0",
                          alert.kind === "task_overdue" ? "text-danger" : "text-warn-text",
                        )}
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        setTab(alert.targetTab);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-xs font-semibold text-forest" title={alert.title}>
                        {alert.title}
                      </p>
                      <p className="text-xs text-forest-muted">{alert.detail}</p>
                    </button>
                    {(alert.minutesLeft ?? Infinity) > 1 && <select value="" aria-label={`Tunda pengingat ${alert.title}`} className="min-h-9 max-w-24 rounded-lg bg-sand-soft px-1 text-xs"
                      onChange={e => { if (e.target.value) snooze(alert.id, Number(e.target.value)); }}>
                      <option value="" disabled>Tunda</option>
                      {[1,5,10,15,30,60].filter(n => n < (alert.minutesLeft ?? Infinity)).map(n => <option key={n} value={n}>{n} menit</option>)}
                    </select>}
                    <button
                      type="button"
                      aria-label={`Tutup pengingat: ${alert.title}`}
                      onClick={() => dismissAlert(alert.id)}
                      className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-forest-muted hover:bg-sand/70 hover:text-forest"
                    >
                      <X size={12} aria-hidden />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          {isPending ? (
            <p className="text-sm text-forest-muted">Memuat notifikasi...</p>
          ) : isError ? (
            <p className="text-sm text-danger">Gagal memuat notifikasi.</p>
          ) : (
            <ReminderRows
              counts={counts}
              onOverdueClick={openSupporting}
              onActionEmailsClick={openEmailDigest}
            />
          )}
        </PopoverContent>
      </Popover>
      <TooltipContent side="bottom">Notifikasi</TooltipContent>
    </Tooltip>
  );
}
