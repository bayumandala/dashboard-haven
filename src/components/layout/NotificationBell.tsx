import { useState } from "react";
import { Bell } from "lucide-react";
import { ReminderRows, scrollToSupportingTasks } from "../../features/reminders/ReminderHub";
import { useReminders } from "../../features/reminders/useReminders";
import { useToday } from "../../hooks/useToday";
import { useUiStore } from "../../stores/uiStore";
import { IconButton } from "../ui/IconButton";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/Popover";

export function NotificationBell() {
  const today = useToday();
  const { data } = useReminders(today);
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

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <IconButton aria-label="Notifikasi">
          <Bell size={18} aria-hidden />
          {badge > 0 ? (
            <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-xs text-cream tabular-nums">
              {badge > 9 ? "9+" : badge}
            </span>
          ) : null}
        </IconButton>
      </PopoverTrigger>
      <PopoverContent className="w-56">
        <p className="mb-3 text-xs tracking-wider uppercase text-forest-muted">REMINDER HUB</p>
        <ReminderRows counts={counts} onOverdueClick={openSupporting} />
      </PopoverContent>
    </Popover>
  );
}
