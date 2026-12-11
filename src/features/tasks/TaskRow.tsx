import { useState } from "react";
import { MoreHorizontal, Play, Timer } from "lucide-react";
import { Badge } from "../../components/ui/Badge";
import { IconButton } from "../../components/ui/IconButton";
import { RoundCheckbox } from "../../components/ui/RoundCheckbox";
import { StartTimerPopover } from "../timer/StartTimerPopover";
import { cn } from "../../lib/cn";
import { useTimerStore } from "../../stores/timerStore";
import type { LocalDate, TaskWithProject } from "../../types/domain";
import {
  useDeleteTask,
  useDemoteToSupporting,
  useMoveTaskToToday,
  usePromoteToMit,
  useSetTaskDone,
} from "./useTasks";

export type TaskRowVariant = "mit" | "supporting" | "inbox";

export interface TaskRowProps {
  task: TaskWithProject;
  variant: TaskRowVariant;
  today: LocalDate;
  onEdit: (task: TaskWithProject) => void;
}

export function TaskRow({ task, variant, today, onEdit }: TaskRowProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const setDone = useSetTaskDone();
  const promote = usePromoteToMit();
  const demote = useDemoteToSupporting();
  const moveToToday = useMoveTaskToToday();
  const deleteTask = useDeleteTask();
  const timerStatus = useTimerStore((s) => s.status);
  const timerTaskId = useTimerStore((s) => s.taskId);
  const isActiveTask = timerStatus !== "idle" && timerTaskId === task.id;
  const timerBusy = timerStatus !== "idle" && !isActiveTask;

  const isDone = task.isDone;
  const isOverdue = !isDone && task.dueDate !== null && task.dueDate < today;
  const category = task.projectCategory ?? task.projectName;
  const importanceVariant =
    task.importance === "High" ? "high" : task.importance === "Med" ? "med" : "low";

  const title = (
    <span
      title={task.title}
      className={cn(
        "min-w-0 flex-1 truncate",
        variant === "mit" ? "text-md" : "text-sm",
        isDone && "text-forest-muted line-through",
      )}
    >
      {task.title}
    </span>
  );

  const badges = (
    <>
      {category ? <Badge variant="category">{category}</Badge> : null}
      <Badge variant={importanceVariant}>{task.importance}</Badge>
      <span className="shrink-0 text-xs text-forest-muted">{task.estMinutes}m</span>
      {isOverdue ? <Badge variant="danger">Overdue</Badge> : null}
    </>
  );

  if (variant === "inbox") {
    return (
      <div className="flex min-h-8 items-center gap-2 py-1">
        {title}
        {badges}
        <button
          type="button"
          className="inline-flex h-8 shrink-0 items-center rounded-[var(--radius-control)] px-2 text-sm text-forest hover:bg-sand/60 disabled:opacity-50"
          disabled={moveToToday.isPending}
          onClick={() => moveToToday.mutate({ id: task.id, today })}
        >
          → Hari Ini
        </button>
        <button
          type="button"
          className="inline-flex h-8 shrink-0 items-center rounded-[var(--radius-control)] px-2 text-sm text-forest hover:bg-sand/60 disabled:opacity-50"
          disabled={promote.isPending}
          onClick={() => promote.mutate({ id: task.id, today })}
        >
          → MIT
        </button>
        <button
          type="button"
          className="inline-flex h-8 shrink-0 items-center rounded-[var(--radius-control)] px-2 text-sm text-danger hover:bg-danger-soft/60 disabled:opacity-50"
          disabled={deleteTask.isPending}
          onClick={() => deleteTask.mutate(task.id)}
        >
          Hapus
        </button>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "relative flex items-center gap-2",
        variant === "mit" ? "h-12" : "min-h-8 py-1",
      )}
    >
      <RoundCheckbox
        checked={isDone}
        disabled={setDone.isPending}
        aria-label={`Tandai selesai: ${task.title}`}
        onCheckedChange={(done) => setDone.mutate({ id: task.id, done })}
      />
      {title}
      {badges}
      {isActiveTask ? (
        <span title="Timer sedang berjalan" className="inline-flex">
          <IconButton aria-label="Timer sedang berjalan" disabled>
            <Timer size={16} aria-hidden className="motion-safe:animate-pulse" />
          </IconButton>
        </span>
      ) : timerBusy ? (
        <span title="Timer sedang berjalan" className="inline-flex">
          <IconButton aria-label="Timer sedang berjalan" disabled>
            <Play size={16} aria-hidden />
          </IconButton>
        </span>
      ) : (
        <StartTimerPopover taskId={task.id} label={task.title}>
          <IconButton aria-label={`Mulai timer: ${task.title}`} title="Mulai timer fokus">
            <Play size={16} aria-hidden />
          </IconButton>
        </StartTimerPopover>
      )}
      <div className="relative shrink-0">
        <IconButton
          aria-label={`Aksi tugas: ${task.title}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((v) => !v)}
        >
          <MoreHorizontal size={18} aria-hidden />
        </IconButton>
        {menuOpen ? (
          <div
            role="menu"
            className="absolute right-0 top-full z-10 mt-1 flex min-w-36 flex-col rounded-[var(--radius-control)] border border-sand bg-cream p-1 shadow-[var(--shadow-card)]"
          >
            <button
              type="button"
              role="menuitem"
              className="flex h-8 items-center rounded-[var(--radius-control)] px-2 text-left text-sm text-forest hover:bg-sand/60"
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
                className="flex h-8 items-center rounded-[var(--radius-control)] px-2 text-left text-sm text-forest hover:bg-sand/60 disabled:opacity-50"
                disabled={demote.isPending}
                onClick={() => {
                  setMenuOpen(false);
                  demote.mutate(task.id);
                }}
              >
                ↓ Pendukung
              </button>
            ) : (
              <button
                type="button"
                role="menuitem"
                className="flex h-8 items-center rounded-[var(--radius-control)] px-2 text-left text-sm text-forest hover:bg-sand/60 disabled:opacity-50"
                disabled={promote.isPending}
                onClick={() => {
                  setMenuOpen(false);
                  promote.mutate({ id: task.id, today });
                }}
              >
                ↑ MIT
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              className="flex h-8 items-center rounded-[var(--radius-control)] px-2 text-left text-sm text-danger hover:bg-danger-soft/60 disabled:opacity-50"
              disabled={deleteTask.isPending}
              onClick={() => {
                setMenuOpen(false);
                deleteTask.mutate(task.id);
              }}
            >
              Hapus
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
