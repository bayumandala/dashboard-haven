import { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Badge, type BadgeProps } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { toastWithUndo } from "../../components/ui/createdToast";
import { EmptyState } from "../../components/ui/EmptyState";
import { RoundCheckbox } from "../../components/ui/RoundCheckbox";
import { SectionHeader } from "../../components/ui/SectionHeader";
import { Select } from "../../components/ui/Select";
import { TextField } from "../../components/ui/TextField";
import { TrashDialog } from "../../components/ui/TrashDialog";
import { useToday } from "../../hooks/useToday";
import { cn } from "../../lib/cn";
import type { TaskPriority, TaskWithProject } from "../../types/domain";
import { useProjectsForSelect } from "../projects/useProjects";
import { TaskDialog } from "./TaskDialog";
import {
  useAllTasks,
  useDeleteTask,
  useDeletedTasks,
  useMoveTaskToToday,
  usePermanentDeleteTask,
  usePromoteToMit,
  useRestoreTask,
  useSetTaskDone,
  useTodayTasks,
  type TaskListFilters,
} from "./useTasks";

const PRIORITY_BADGE: Record<TaskPriority, NonNullable<BadgeProps["variant"]>> = {
  MIT: "high",
  Reguler: "med",
  Inbox: "category",
};

const IMPORTANCE_BADGE: Record<TaskWithProject["importance"], NonNullable<BadgeProps["variant"]>> = {
  High: "high",
  Med: "med",
  Low: "low",
};

type StatusFilter = NonNullable<TaskListFilters["status"]>;
type PriorityFilter = NonNullable<TaskListFilters["priority"]>;
type ProjectFilter = NonNullable<TaskListFilters["projectId"]>;

export function TasksPage() {
  const today = useToday();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [priority, setPriority] = useState<PriorityFilter>("ALL");
  const [projectId, setProjectId] = useState<ProjectFilter>("ALL");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskWithProject | null>(null);

  const filters: TaskListFilters = {
    status,
    priority,
    projectId,
    search: search.trim() || undefined,
  };
  const { data: tasks = [], isPending, isError } = useAllTasks(filters);
  const { data: inboxTasks = [] } = useAllTasks({ status: "open", priority: "Inbox" });
  const { data: projects } = useProjectsForSelect();
  const { data: todayData } = useTodayTasks(today);
  const setDone = useSetTaskDone();
  const promote = usePromoteToMit();
  const moveToToday = useMoveTaskToToday();
  const deleteTask = useDeleteTask();
  const restoreTask = useRestoreTask();
  const { data: deletedTasks = [] } = useDeletedTasks();
  const permanentDeleteTask = usePermanentDeleteTask();

  function openCreate(): void {
    setEditingTask(null);
    setDialogOpen(true);
  }

  function openEdit(task: TaskWithProject): void {
    setEditingTask(task);
    setDialogOpen(true);
  }

  function handleDialogOpenChange(open: boolean): void {
    setDialogOpen(open);
    if (!open) setEditingTask(null);
  }

  function handleDelete(task: TaskWithProject): void {
    deleteTask.mutate(task.id, {
      onSuccess: () =>
        toastWithUndo("Tugas dihapus", task.title, () => restoreTask.mutateAsync(task.id)),
    });
  }

  const isCurrentMit = editingTask
    ? (todayData?.mits.some((t) => t.id === editingTask.id) ?? false)
    : false;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-xl font-bold text-forest">Tasks</h1>
        <Button variant="primary" onClick={openCreate}>
          <Plus size={15} aria-hidden />
          Tugas Baru
        </Button>
      </div>

      {inboxTasks.length > 0 ? (
        <Card compact className="flex flex-col gap-3">
          <SectionHeader
            title="Inbox Triage"
            right={
              <Badge variant="category">
                {inboxTasks.length} menunggu triage
              </Badge>
            }
          />
          <ul className="flex flex-col gap-2">
            {inboxTasks.map((task, i) => (
              <li
                key={task.id}
                style={{ animationDelay: `${Math.min(i, 8) * 45}ms` }}
                className="task-row-in flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] bg-sand/40 px-2.5 py-1.5 transition-colors hover:bg-sand/60"
              >
                <span className="min-w-40 flex-1 truncate text-sm text-forest" title={task.title}>
                  {task.title}
                </span>
                <Button
                  variant="soft"
                  disabled={promote.isPending}
                  onClick={() => promote.mutate({ id: task.id, today })}
                >
                  Jadikan MIT
                </Button>
                <Button
                  variant="soft"
                  disabled={moveToToday.isPending}
                  onClick={() => moveToToday.mutate({ id: task.id, today })}
                >
                  Jadwalkan Hari Ini
                </Button>
                <Button variant="ghost" onClick={() => openEdit(task)}>
                  Edit
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card compact>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <TextField
            label="Cari judul"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari tugas…"
          />
          <div className="flex flex-col gap-1">
            <span className="text-sm font-medium text-forest">Status</span>
            <Select
              aria-label="Status"
              value={status}
              options={[
                { value: "all", label: "Semua" },
                { value: "open", label: "Belum Selesai" },
                { value: "done", label: "Selesai" },
              ]}
              onValueChange={setStatus}
            />
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-sm font-medium text-forest">Prioritas</span>
            <Select
              aria-label="Prioritas"
              value={priority}
              options={[
                { value: "ALL", label: "Semua" },
                { value: "MIT", label: "MIT" },
                { value: "Reguler", label: "Reguler" },
                { value: "Inbox", label: "Inbox" },
              ]}
              onValueChange={setPriority}
            />
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-sm font-medium text-forest">Proyek</span>
            <Select
              aria-label="Proyek"
              value={projectId}
              options={[
                { value: "ALL", label: "Semua proyek" },
                { value: "NONE", label: "Tanpa proyek" },
                ...(projects ?? []).map((project) => ({
                  value: project.id,
                  label: project.name,
                })),
              ]}
              onValueChange={setProjectId}
            />
          </div>
        </div>
      </Card>

      <Card compact className="flex flex-col gap-3">
        <SectionHeader
          title="Semua Tugas"
          right={<Badge variant="category">{tasks.length} tugas</Badge>}
        />
        {isPending ? (
          <p className="text-sm text-forest-muted">Memuat tugas…</p>
        ) : isError ? (
          <p className="text-sm text-danger">Gagal memuat tugas.</p>
        ) : tasks.length === 0 ? (
          <EmptyState
            compact
            title="Tidak ada tugas"
            description="Tidak ada tugas yang cocok dengan filter."
          />
        ) : (
          <ul className="flex flex-col divide-y divide-sand/70">
            {tasks.map((task, i) => (
              <li
                key={task.id}
                style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}
                className="task-row-in flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] px-2 py-2 transition-colors hover:bg-sand/30"
              >
                <RoundCheckbox
                  checked={task.isDone}
                  disabled={setDone.isPending}
                  aria-label={`Tandai selesai: ${task.title}`}
                  onCheckedChange={(done) => setDone.mutate({ id: task.id, done })}
                />
                <span
                  data-done={task.isDone}
                  className={cn(
                    "task-strike min-w-40 flex-1 truncate text-sm text-forest",
                    task.isDone && "text-forest-muted",
                  )}
                  title={task.title}
                >
                  {task.title}
                </span>
                <Badge variant={PRIORITY_BADGE[task.priority]}>{task.priority}</Badge>
                <Badge variant={IMPORTANCE_BADGE[task.importance]}>{task.importance}</Badge>
                <span className="text-xs text-forest-muted">
                  {task.projectName ?? "Tanpa proyek"}
                </span>
                <span className="text-xs tabular-nums text-forest-muted">
                  {task.dueDate ?? "Tanpa tenggat"}
                </span>
                <span className="text-xs tabular-nums text-forest-muted">
                  {task.estMinutes} / {task.actualMinutes} menit
                </span>
                <Button variant="ghost" onClick={() => openEdit(task)}>
                  Edit
                </Button>
                <Button
                  variant="danger"
                  disabled={deleteTask.isPending}
                  onClick={() => handleDelete(task)}
                >
                  Hapus
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <TaskDialog
        open={dialogOpen}
        onOpenChange={handleDialogOpenChange}
        task={editingTask}
        today={today}
        mitCount={todayData?.mits.length ?? 0}
        isCurrentMit={isCurrentMit}
      />

      <div className="flex justify-end pt-2">
        <TrashDialog
          label="Sampah Tugas"
          description="Pulihkan tugas yang terhapus atau hapus secara permanen."
          items={deletedTasks.map((task) => ({
            id: task.id,
            title: task.title,
            meta: `${task.priority}${task.projectName ? ` · ${task.projectName}` : ""}`,
            deletedAt: task.deletedAt,
          }))}
          onRestore={(id) =>
            restoreTask.mutate(id, {
              onSuccess: () => toast.success("Tugas dipulihkan"),
              onError: () => toast.error("Gagal memulihkan tugas"),
            })
          }
          onPermanentDelete={(id) =>
            permanentDeleteTask.mutate(id, {
              onSuccess: () => toast.success("Tugas dihapus permanen"),
              onError: () => toast.error("Gagal menghapus tugas secara permanen"),
            })
          }
          busy={restoreTask.isPending || permanentDeleteTask.isPending}
        />
      </div>
    </div>
  );
}

export default TasksPage;
