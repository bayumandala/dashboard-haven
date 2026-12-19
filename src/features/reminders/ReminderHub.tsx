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

/** Scroll to email digest panel after tab state settles; immediate try covers already-mounted Home. */
export function scrollToEmailDigest(): void {
  const behavior: ScrollBehavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? "auto"
    : "smooth";
  const scroll = () =>
    document.getElementById("email-digest-panel")?.scrollIntoView({ behavior });
  if (document.getElementById("email-digest-panel")) {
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
}

function ReminderRow({ icon: Icon, label, value, valueClassName }: ReminderRowProps) {
  return (
    <>
      <Icon size={14} aria-hidden className="shrink-0 text-forest-muted" />
      <span className="flex-1 text-[13px] leading-tight text-forest">{label}</span>
      <span className={cn("text-[13px] leading-tight tabular-nums font-semibold", value > 0 && "reminder-reveal inline-block", valueClassName)}>{value}</span>
    </>
  );
}

export function ReminderRows({
  counts,
  onOverdueClick,
  onActionEmailsClick,
}: {
  counts: ReminderCounts;
  onOverdueClick: () => void;
  onActionEmailsClick?: () => void;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <button
        type="button"
        onClick={onOverdueClick}
        className="flex w-full items-center gap-2 rounded-[var(--radius-control)] py-0.5 text-left"
      >
        <ReminderRow
          icon={AlertCircle}
          label="Overdue"
          value={counts.overdue}
          valueClassName={counts.overdue > 0 ? "text-danger" : undefined}
        />
      </button>
      <div className="flex items-center gap-2 py-0.5">
        <ReminderRow icon={CalendarClock} label="Deadline 7 hari" value={counts.dueThisWeek} />
      </div>
      <button
        type="button"
        onClick={onActionEmailsClick}
        className="flex w-full items-center gap-2 rounded-[var(--radius-control)] py-0.5 text-left"
      >
        <ReminderRow icon={Mail} label="Email Aksi" value={counts.actionEmails} />
      </button>
      <div className="flex items-center gap-2 py-0.5">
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

  function openEmailDigest(): void {
    setTab("home");
    scrollToEmailDigest();
  }

  return (
    <Card compact className="shrink-0 py-2.5">
      <h2 className="mb-1.5 font-display text-sm font-semibold text-forest">Panel Pengingat</h2>
      {isPending ? (
        <p className="text-sm text-forest-muted">Memuat ringkasan...</p>
      ) : isError ? (
        <p className="text-sm text-danger">Gagal memuat ringkasan pengingat.</p>
      ) : (
        <ReminderRows
          counts={data ?? EMPTY_COUNTS}
          onOverdueClick={openSupporting}
          onActionEmailsClick={openEmailDigest}
        />
      )}
    </Card>
  );
}
