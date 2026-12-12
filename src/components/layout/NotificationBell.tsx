import { useState } from "react";
import { Bell } from "lucide-react";
import {
  ReminderRows,
  scrollToEmailDigest,
  scrollToSupportingTasks,
} from "../../features/reminders/ReminderHub";
import { useReminders } from "../../features/reminders/useReminders";
import { useToday } from "../../hooks/useToday";
import { useUiStore } from "../../stores/uiStore";
import { IconButton } from "../ui/IconButton";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/Popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/Tooltip";

export function NotificationBell() {
  const today = useToday();
  const { data, isPending, isError } = useReminders(today);
  const setTab = useUiStore((s) => s.setTab);
  const setSupportingOpen = useUiStore((s) => s.setSupportingOpen);
  const [open, setOpen] = useState(false);

  const counts = data ?? { overdue: 0, dueThisWeek: 0, actionEmails: 0, riskyProjects: 0 };
  const badge = counts.overdue + counts.actionEmails;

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
            <span aria-hidden className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-xs text-cream tabular-nums">
              {badge > 9 ? "9+" : badge}
            </span>
          ) : null}
        </IconButton>
        </TooltipTrigger>
      </PopoverTrigger>
      <PopoverContent className="w-56">
        <h2 className="mb-3 font-display text-sm font-semibold text-forest">Notifikasi</h2>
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
