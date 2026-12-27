import { PanelSkeleton } from "../../components/ui/PanelSkeleton";
import { useWorkspace } from "../../stores/workspace";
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

function revealPanel(panel: "tasks" | "email", target: string) {
  useUiStore.getState().setFocus("normal");
  useUiStore.setState({extraPanel: useWorkspace.getState().order[2].includes(panel)});
  useWorkspace.setState(s => ({hidden: s.hidden.filter(id => id !== panel), collapsed: s.collapsed.filter(id => id !== panel)}));
  const observer = new MutationObserver(scroll);
  const timeout = window.setTimeout(() => observer.disconnect(), 5000);
  function scroll() {
    const node = document.getElementById(target);
    if (!node) return;
    observer.disconnect();
    window.clearTimeout(timeout);
    node.scrollIntoView({behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"});
  }
  observer.observe(document.body, {childList:true, subtree:true});
  requestAnimationFrame(scroll);
}

export function scrollToSupportingTasks() {
  revealPanel("tasks", "supporting-tasks");
}

export function scrollToEmailDigest() {
  revealPanel("email", "email-digest-panel");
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
      <h2 className="mb-1.5 font-display text-sm font-semibold text-forest">Pengingat</h2>
      {isPending ? (
        <PanelSkeleton shape="summary" label="Memuat ringkasan..."/>
      ) : isError ? (
        <p className="text-sm text-danger">Gagal memuat ringkasan pengingat.</p>
      ) : data && Object.values(data).every(value => value === 0) ? (
        <p className="text-xs text-forest-muted">Tidak ada pengingat.</p>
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
