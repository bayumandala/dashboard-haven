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
  const behavior: ScrollBehavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? "auto"
    : "smooth";
  const scroll = () =>
    document.getElementById("supporting-tasks")?.scrollIntoView({ behavior });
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
      <span className={cn("tabular-nums font-semibold", value > 0 && "reminder-reveal inline-block", valueClassName)}>{value}</span>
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
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={onOverdueClick}
        className="flex min-h-7 w-full items-center gap-2 rounded-[var(--radius-control)] py-0.5 text-left"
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
          valueClassName={counts.riskyProjects > 0 ? "text-warn-text" : undefined}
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
  const { data, isPending, isError } = useReminders(today);
  const setTab = useUiStore((s) => s.setTab);
  const setSupportingOpen = useUiStore((s) => s.setSupportingOpen);

  function openSupporting(): void {
    setTab("home");
    setSupportingOpen(true);
    scrollToSupportingTasks();
  }

  return (
    <Card compact className="h-[156px] shrink-0">
      <h2 className="mb-3 font-display text-sm font-semibold text-forest">Panel Pengingat</h2>
      {isPending ? (
        <p className="text-sm text-forest-muted">Memuat ringkasan...</p>
      ) : isError ? (
        <p className="text-sm text-danger">Gagal memuat ringkasan pengingat.</p>
      ) : (
        <ReminderRows counts={data ?? EMPTY_COUNTS} onOverdueClick={openSupporting} />
      )}
    </Card>
  );
}
