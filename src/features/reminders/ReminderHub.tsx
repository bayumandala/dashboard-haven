import { AlertCircle, CalendarClock, FolderKanban, Mail, type LucideIcon } from "lucide-react";
import { Card } from "../../components/ui/Card";
import { useToday } from "../../hooks/useToday";
import { cn } from "../../lib/cn";
import { useUiStore } from "../../stores/uiStore";
import type { LocalDate, ReminderCounts } from "../../types/domain";
import { useReminders } from "./useReminders";

const EMPTY_COUNTS: ReminderCounts = {
  overdue: 0,
  dueThisWeek: 0,
  actionEmails: 0,
  riskyProjects: 0,
};

/** Scroll after tab/supporting state settles; immediate try covers already-mounted Home. */
export function scrollToSupportingTasks(): void {
  const scroll = () =>
    document.getElementById("supporting-tasks")?.scrollIntoView({ behavior: "smooth" });
  if (document.getElementById("supporting-tasks")) {
    scroll();
  } else {
    requestAnimationFrame(scroll);
  }
}

interface ReminderRowProps {
  icon: LucideIcon;
  label: string;
  value: number;
  valueClassName?: string;
  hint?: string;
}

function ReminderRow({ icon: Icon, label, value, valueClassName, hint }: ReminderRowProps) {
  return (
    <>
      <Icon size={16} aria-hidden className="shrink-0 text-forest-muted" />
      <span className="flex-1 text-sm text-forest">{label}</span>
      {hint ? <span className="text-xs text-forest-muted">{hint}</span> : null}
      <span className={cn("tabular-nums font-semibold", valueClassName)}>{value}</span>
    </>
  );
}

export function ReminderRows({
  counts,
  onOverdueClick,
}: {
  counts: ReminderCounts;
  onOverdueClick: () => void;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      <button
        type="button"
        onClick={onOverdueClick}
        className="flex w-full items-center gap-2 text-left"
      >
        <ReminderRow
          icon={AlertCircle}
          label="Overdue"
          value={counts.overdue}
          valueClassName={counts.overdue > 0 ? "text-danger" : undefined}
        />
      </button>
      <div className="flex items-center gap-2">
        <ReminderRow icon={CalendarClock} label="Deadline 7 hari" value={counts.dueThisWeek} />
      </div>
      <div className="flex items-center gap-2">
        <ReminderRow
          icon={Mail}
          label="Email Aksi"
          value={counts.actionEmails}
          hint={counts.actionEmails === 0 ? "aktif di M2" : undefined}
        />
      </div>
      <div className="flex items-center gap-2">
        <ReminderRow
          icon={FolderKanban}
          label="Proyek Berisiko"
          value={counts.riskyProjects}
          valueClassName={counts.riskyProjects > 0 ? "text-warn" : undefined}
        />
      </div>
    </div>
  );
}

export interface ReminderHubProps {
  today?: LocalDate;
}

export function ReminderHub({ today: todayProp }: ReminderHubProps) {
  const hookToday = useToday();
  const today = todayProp ?? hookToday;
  const { data } = useReminders(today);
  const setTab = useUiStore((s) => s.setTab);
  const setSupportingOpen = useUiStore((s) => s.setSupportingOpen);

  function openSupporting(): void {
    setTab("home");
    setSupportingOpen(true);
    scrollToSupportingTasks();
  }

  return (
    <Card>
      <p className="mb-3 text-xs tracking-wider uppercase text-forest-muted">REMINDER HUB</p>
      <ReminderRows counts={data ?? EMPTY_COUNTS} onOverdueClick={openSupporting} />
    </Card>
  );
}
