import { useEffect, useState, type CSSProperties, type KeyboardEvent } from "react";
import { MoreHorizontal, Play, Timer } from "lucide-react";
import { toast } from "sonner";
import { toastWithUndo } from "../../components/ui/createdToast";
import { Badge } from "../../components/ui/Badge";
import { IconButton } from "../../components/ui/IconButton";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/Popover";
import { RoundCheckbox } from "../../components/ui/RoundCheckbox";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/Tooltip";
import { StartTimerPopover } from "../timer/StartTimerPopover";
import { cn } from "../../lib/cn";
import { useTimerStore } from "../../stores/timerStore";
import type { LocalDate, TaskWithProject } from "../../types/domain";
import {
  useDeleteTask,
  useDemoteToSupporting,
  useMoveTaskToToday,
  usePromoteToMit,
  useRestoreTask,
  useSetTaskDone,
} from "./useTasks";

export type TaskRowVariant = "mit" | "supporting" | "inbox";

// Tampilkan centang sebelum daftar diurutkan ulang.
const TOGGLE_DELAY_MS = 160;

export interface TaskRowProps {
  task: TaskWithProject;
  variant: TaskRowVariant;
  today: LocalDate;
  onEdit: (task: TaskWithProject) => void;
  onSelect?: (task: TaskWithProject) => void;
  selected?: boolean;
  onSelectedChange?: (selected: boolean) => void;
  className?: string;
  style?: CSSProperties;
}

export function TaskRow({
  task,
  variant,
  today,
  onEdit,
  onSelect,
  selected = false,
  onSelectedChange,
  className,
  style,
}: TaskRowProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const setDone = useSetTaskDone();
  const promote = usePromoteToMit();
  const demote = useDemoteToSupporting();
  const moveToToday = useMoveTaskToToday();
  const deleteTask = useDeleteTask();
  const restoreTask = useRestoreTask();
  const timerStatus = useTimerStore((s) => s.status);
  const timerTaskId = useTimerStore((s) => s.taskId);
  const isActiveTask = timerStatus !== "idle" && timerTaskId === task.id;
  const timerBusy = timerStatus !== "idle" && !isActiveTask;
  const [pendingDone, setPendingDone] = useState<boolean | null>(null);
  // Data segar dari invalidate sudah mencapai target toggle: lepas override lokal.
  useEffect(() => {
    if (pendingDone !== null && task.isDone === pendingDone) setPendingDone(null);
  }, [pendingDone, task.isDone]);

  const isDone = task.isDone;
  const effectiveDone = pendingDone ?? isDone;
  const completing = pendingDone === true;
  const uncompleting = pendingDone === false;
  const duePast = task.dueDate !== null && task.dueDate < today;
  const isOverdue = !effectiveDone && duePast;
  // Badge Overdue tetap ter-mount selama animasi keluar, lepas saat pendingDone berhenti (data done tiba).
  const showOverdue = isOverdue || (completing && duePast);
  const overdueExiting = completing && duePast;
  const overdueEntering = uncompleting && duePast;
  const category = task.projectCategory ?? task.projectName;
  const categoryVariant =
    task.projectCategory === "Pribadi"
      ? "pribadi"
      : task.projectCategory === "Kerja"
        ? "kerja"
        : "category";
  const importanceVariant =
    task.importance === "High" ? "high" : task.importance === "Med" ? "med" : "low";

  const badges = (
    <>
      {category ? <Badge variant={categoryVariant}>{category}</Badge> : null}
      <Badge variant={importanceVariant}>{task.importance === "High" ? "Tinggi" : task.importance === "Med" ? "Sedang" : "Rendah"}</Badge>
      <span className="shrink-0 text-xs text-forest-muted">{task.estMinutes}m</span>
      {showOverdue ? (
        <span
          className={cn("badge-exit", overdueExiting && "badge-exit-out", overdueEntering && "badge-enter")}
          aria-hidden={overdueExiting || undefined}
        >
          <Badge variant="danger" className="badge-exit-inner">
            Terlambat
          </Badge>
        </span>
      ) : null}
    </>
  );

  function undoDone(done: boolean) {
    toastWithUndo(done ? "Tugas selesai" : "Tugas dibuka kembali", task.title, () => setDone.mutateAsync({ id: task.id, done: !done }));
  }

  function handleCheckedChange(done: boolean): void {
    if (pendingDone !== null || done === isDone || setDone.isPending) return;
    setPendingDone(done);
    const commit = () => {
      void setDone.mutateAsync({ id: task.id, done }).then(() => undoDone(done)).catch(() => {
        setPendingDone(null);
        toast.error("Gagal memperbarui status tugas.");
      });
    };
    // Keep the requested update even if navigation unmounts the row during the check animation.
    if (variant === "supporting" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      window.setTimeout(commit, TOGGLE_DELAY_MS);
    } else commit();
  }

  function handleMenuKeyDown(e: KeyboardEvent<HTMLDivElement>): void {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Home" && e.key !== "End") {
      return;
    }
    const items = Array.from(
      e.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]:not(:disabled)'),
    );
    if (items.length === 0) return;
    e.preventDefault();
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? items.length - 1
          : e.key === "ArrowDown"
            ? (index + 1) % items.length
            : (index - 1 + items.length) % items.length;
    items[next]?.focus();
  }

  return (
    <div
      onClick={
        onSelect
          ? (e) => {
              const target = e.target as HTMLElement;
              if (target.closest("button, a, input, [role='checkbox'], [role='menu'], [data-radix-popper-content-wrapper]")) {
                return;
              }
              onSelect(task);
            }
          : undefined
      }
      className={cn(
        "task-entry relative flex items-center gap-2 rounded-[var(--radius-control)] transition-colors",
        onSelect && "cursor-pointer hover:bg-sand/30",
        variant === "mit" ? "min-h-14 py-1" : "min-h-8 py-0",
        variant === "inbox" && selected && "bg-sand/50",
        className,
      )}
      style={style}
    >
      {variant !== "inbox" ? (
        <RoundCheckbox
          checked={effectiveDone}
          disabled={setDone.isPending || pendingDone !== null}
          aria-label={`Tandai selesai: ${task.title}`}
          onCheckedChange={handleCheckedChange}
        />
      ) : onSelectedChange ? (
        <button
          type="button"
          role="checkbox"
          aria-checked={selected}
          aria-label={`Pilih: ${task.title}`}
          data-checked={selected}
          onClick={() => onSelectedChange(!selected)}
          className="pressable inline-flex h-11 w-11 min-h-11 min-w-11 sm:h-8 sm:w-8 sm:min-h-8 sm:min-w-8 shrink-0 items-center justify-center rounded-[var(--radius-control)]"
        >
          <span
            aria-hidden
            className={cn(
              "inline-flex size-4 items-center justify-center rounded-[4px] border transition-colors",
              selected
                ? "border-forest bg-forest text-cream"
                : "border-[var(--color-control-border)] bg-cream hover:border-forest",
            )}
          >
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              className="size-3"
              fill="none"
              stroke="currentColor"
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path className="task-check-path" d="M20 6 9 17l-5-5" />
            </svg>
          </span>
        </button>
      ) : (
        <span aria-hidden className="inline-block h-11 w-11 shrink-0 sm:h-8 sm:w-8" />
      )}
      <div className="min-w-0 flex-1">
        <button type="button" className="block w-full text-left" onClick={() => onSelect ? onSelect(task) : onEdit(task)}>
          <span className={cn("line-clamp-2 break-words text-base font-[550] leading-snug", effectiveDone && "text-forest-muted line-through")} title={task.title}>{task.title}</span>
        </button>
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-forest-muted">
          {variant === "mit" ? <>{task.projectName && <span className="max-w-full truncate">{task.projectName} · </span>}{task.estMinutes} menit {effectiveDone && " · Selesai"}</> : badges}
        </div>
      </div>
      {isActiveTask ? (
        <span title="Timer sedang berjalan" className="inline-flex">
          <IconButton aria-label="Timer sedang berjalan" disabled>
            <Timer size={16} aria-hidden className="text-sage-strong" />
          </IconButton>
        </span>
      ) : timerBusy ? (
        <span title="Timer sedang berjalan" className="inline-flex">
          <IconButton aria-label="Timer sedang berjalan" disabled>
            <Play size={16} aria-hidden />
          </IconButton>
        </span>
      ) : (
        <Tooltip>
          <StartTimerPopover taskId={task.id} label={task.title}>
            <TooltipTrigger asChild>
              <IconButton aria-label={`Mulai timer: ${task.title}`}>
                <Play size={16} aria-hidden />
              </IconButton>
            </TooltipTrigger>
          </StartTimerPopover>
          <TooltipContent>Mulai timer</TooltipContent>
        </Tooltip>
      )}
      <Popover open={menuOpen} onOpenChange={setMenuOpen}>
        <PopoverTrigger asChild>
          <IconButton aria-label={`Aksi tugas: ${task.title}`} aria-haspopup="menu">
            <MoreHorizontal size={18} aria-hidden />
          </IconButton>
        </PopoverTrigger>
        <PopoverContent className="w-36 p-1" align="end">
          <div role="menu" aria-label={`Aksi tugas: ${task.title}`} className="flex flex-col" onKeyDown={handleMenuKeyDown}>
            <button
              type="button"
              role="menuitem"
              className="flex min-h-11 sm:min-h-8 items-center rounded-[var(--radius-control)] px-2 text-left text-sm text-forest hover:bg-sand/60"
              onClick={() => {
                setMenuOpen(false);
                onEdit(task);
              }}
            >
              Edit
            </button>
            {variant === "mit" ? (
              <button
                type="button"
                role="menuitem"
                className="flex min-h-11 sm:min-h-8 items-center rounded-[var(--radius-control)] px-2 text-left text-sm text-forest hover:bg-sand/60 disabled:opacity-50"
                disabled={demote.isPending}
                onClick={() => {
                  setMenuOpen(false);
                  demote.mutate(task.id, {
                    onError: () => toast.error("Gagal memindahkan tugas ke pendukung."),
                  });
                }}
              >
                ↓ Pendukung
              </button>
            ) : variant === "supporting" ? (
              <button
                type="button"
                role="menuitem"
                className="flex min-h-11 sm:min-h-8 items-center rounded-[var(--radius-control)] px-2 text-left text-sm text-forest hover:bg-sand/60 disabled:opacity-50"
                disabled={promote.isPending}
                onClick={() => {
                  setMenuOpen(false);
                  promote.mutate(
                    { id: task.id, today },
                    { onError: () => toast.error("Gagal mempromosikan tugas ke MIT.") },
                  );
                }}
              >
                ↑ MIT
              </button>
            ) : (
              <>
                <button
                  type="button"
                  role="menuitem"
                  className="flex min-h-11 sm:min-h-8 items-center rounded-[var(--radius-control)] px-2 text-left text-sm text-forest hover:bg-sand/60 disabled:opacity-50"
                  disabled={moveToToday.isPending}
                  onClick={() => {
                    setMenuOpen(false);
                    moveToToday.mutate(
                      { id: task.id, today },
                      { onError: () => toast.error("Gagal memindahkan tugas ke hari ini.") },
                    );
                  }}
                >
                  → Hari Ini
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="flex min-h-11 sm:min-h-8 items-center rounded-[var(--radius-control)] px-2 text-left text-sm text-forest hover:bg-sand/60 disabled:opacity-50"
                  disabled={promote.isPending}
                  onClick={() => {
                    setMenuOpen(false);
                    promote.mutate(
                      { id: task.id, today },
                      { onError: () => toast.error("Gagal mempromosikan tugas ke MIT.") },
                    );
                  }}
                >
                  → MIT
                </button>
              </>
            )}
            <button
              type="button"
              role="menuitem"
              className="flex min-h-11 sm:min-h-8 items-center rounded-[var(--radius-control)] px-2 text-left text-sm text-danger hover:bg-danger-soft/60 disabled:opacity-50"
              disabled={deleteTask.isPending}
              onClick={() => {
                setMenuOpen(false);
                deleteTask.mutate(task.id, {
                  onSuccess: () =>
                    toastWithUndo(
                      variant === "inbox" ? "Item inbox dihapus" : "Tugas dihapus",
                      task.title,
                      () => restoreTask.mutateAsync(task.id),
                    ),
                  onError: () => toast.error("Gagal menghapus tugas."),
                });
              }}
            >
              Hapus
            </button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
