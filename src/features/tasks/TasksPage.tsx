import { PanelSkeleton } from "../../components/ui/PanelSkeleton";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, MoreHorizontal, Plus } from "lucide-react";
import { toast } from "sonner";
import { Badge, type BadgeProps } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { toastWithUndo } from "../../components/ui/createdToast";
import { EmptyState } from "../../components/ui/EmptyState";
import { IconButton } from "../../components/ui/IconButton";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/Popover";
import { RoundCheckbox } from "../../components/ui/RoundCheckbox";
import { SectionHeader } from "../../components/ui/SectionHeader";
import { Select } from "../../components/ui/Select";
import { TextField } from "../../components/ui/TextField";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/Tooltip";
import { TrashDialog } from "../../components/ui/TrashDialog";
import { useToday } from "../../hooks/useToday";
import { cn } from "../../lib/cn";
import { sortTasks, type SortDir, type TaskSortKey } from "../../lib/taskSort";
import type { ID, TaskPriority, TaskWithProject } from "../../types/domain";
import { useProjectsForSelect } from "../projects/useProjects";
import { TaskDetailDialog } from "./TaskDetailDialog";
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

const TOGGLE_DELAY_MS = 450;
const FLIP_MS = 380;
const FLIP_EASING = "cubic-bezier(0.22, 1, 0.36, 1)";

type StatusFilter = NonNullable<TaskListFilters["status"]>;
type PriorityFilter = NonNullable<TaskListFilters["priority"]>;
type ProjectFilter = NonNullable<TaskListFilters["projectId"]>;

function TasksPageRow({
  task,
  index,
  today,
  onSelect,
  onEdit,
  onDelete,
  deletePending,
  rowRef,
}: {
  task: TaskWithProject;
  index: number;
  today: string;
  onSelect: (task: TaskWithProject) => void;
  onEdit: (task: TaskWithProject) => void;
  onDelete: (task: TaskWithProject) => void;
  deletePending: boolean;
  rowRef: (el: HTMLLIElement | null) => void;
}) {
  const setDone = useSetTaskDone();
  const [menuOpen, setMenuOpen] = useState(false);
  const [pendingDone, setPendingDone] = useState<boolean | null>(null);
  const completeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (completeTimer.current) clearTimeout(completeTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (pendingDone !== null && task.isDone === pendingDone) setPendingDone(null);
  }, [pendingDone, task.isDone]);

  const effectiveDone = pendingDone ?? task.isDone;
  const duePast = task.dueDate !== null && task.dueDate < today;
  const isOverdue = !effectiveDone && duePast;
  const completing = pendingDone === true;
  const uncompleting = pendingDone === false;
  const showOverdue = isOverdue || (completing && duePast);

  function handleCheckedChange(done: boolean): void {
    if (pendingDone !== null || done === task.isDone) return;
    setPendingDone(done);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    completeTimer.current = setTimeout(
      () => {
        setDone.mutate(
          { id: task.id, done },
          {
            onError: () => {
              setPendingDone(null);
              toast.error("Gagal memperbarui status tugas.");
            },
          },
        );
      },
      reduced ? 0 : TOGGLE_DELAY_MS,
    );
  }

  return (
    <li
      ref={rowRef}
      style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
      onClick={() => onSelect(task)}
      className="task-row-in relative flex cursor-pointer flex-wrap items-center gap-2 rounded-[var(--radius-control)] px-2 py-2 transition-colors hover:bg-sand/30"
    >
      <span onClick={(e) => e.stopPropagation()} className="inline-flex">
        <RoundCheckbox
          checked={effectiveDone}
          disabled={setDone.isPending || pendingDone !== null}
          aria-label={`Tandai selesai: ${task.title}`}
          onCheckedChange={handleCheckedChange}
        />
      </span>
      <button type="button" title={task.title} className={cn("min-w-32 flex-1 text-left text-base font-medium leading-snug", effectiveDone && "text-forest-muted line-through")}
        onClick={e => { e.stopPropagation(); onSelect(task); }}>
        <span className="line-clamp-2 break-words">{task.title}</span>
      </button>
      <Badge variant={PRIORITY_BADGE[task.priority]}>{task.priority === "MIT" ? "Utama" : task.priority}</Badge>
      <Badge variant={IMPORTANCE_BADGE[task.importance]}>{task.importance === "High" ? "Tinggi" : task.importance === "Med" ? "Sedang" : "Rendah"}</Badge>
      {showOverdue ? (
        <span
          className={cn(
            "badge-exit",
            completing && duePast && "badge-exit-out",
            uncompleting && duePast && "badge-enter",
          )}
          aria-hidden={(completing && duePast) || undefined}
        >
          <Badge variant="danger" className="badge-exit-inner">
            Overdue
          </Badge>
        </span>
      ) : null}
      <span className="text-xs text-forest-muted">{task.projectName ?? "Tanpa proyek"}</span>
      <span className="text-xs tabular-nums text-forest-muted">
        {task.dueDate ?? "Tanpa tenggat"}
      </span>
      <span className="text-xs tabular-nums text-forest-muted">
        {task.estMinutes} / {task.actualMinutes} menit
      </span>
      <Popover open={menuOpen} onOpenChange={setMenuOpen}>
        <PopoverTrigger asChild>
          <IconButton
            aria-label={`Aksi tugas: ${task.title}`}
            aria-haspopup="menu"
            onClick={(e) => e.stopPropagation()}
          >
            <MoreHorizontal size={18} aria-hidden />
          </IconButton>
        </PopoverTrigger>
        <PopoverContent
          className="w-36 p-1"
          align="end"
          onClick={(e) => e.stopPropagation()}
        >
          <div role="menu" aria-label={`Aksi tugas: ${task.title}`} className="flex flex-col">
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
            <button
              type="button"
              role="menuitem"
              disabled={deletePending}
              className="flex min-h-11 sm:min-h-8 items-center rounded-[var(--radius-control)] px-2 text-left text-sm text-danger hover:bg-danger-soft/60 disabled:opacity-50"
              onClick={() => {
                setMenuOpen(false);
                onDelete(task);
              }}
            >
              Hapus
            </button>
          </div>
        </PopoverContent>
      </Popover>
    </li>
  );
}

export function TasksPage() {
  const today = useToday();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [priority, setPriority] = useState<PriorityFilter>("ALL");
  const [projectId, setProjectId] = useState<ProjectFilter>("ALL");
  const [sortBy, setSortBy] = useState<TaskSortKey>("dueDate");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskWithProject | null>(null);
  const [viewingTaskId, setViewingTaskId] = useState<ID | null>(null);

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
  const promote = usePromoteToMit();
  const moveToToday = useMoveTaskToToday();
  const deleteTask = useDeleteTask();
  const restoreTask = useRestoreTask();
  const { data: deletedTasks = [] } = useDeletedTasks();
  const permanentDeleteTask = usePermanentDeleteTask();

  const sortedTasks = useMemo(
    () => sortTasks(tasks, sortBy, sortDir),
    [tasks, sortBy, sortDir],
  );

  const rowEls = useRef(new Map<string, HTMLLIElement>());
  const prevTops = useRef(new Map<string, number>());
  const flipAnims = useRef(new Map<string, Animation>());

  useLayoutEffect(() => {
    const tops = new Map<string, number>();
    for (const [id, el] of rowEls.current) tops.set(id, el.offsetTop);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      for (const task of sortedTasks) {
        const el = rowEls.current.get(task.id);
        const prev = prevTops.current.get(task.id);
        const next = tops.get(task.id);
        if (!el || prev === undefined || next === undefined) continue;
        const dy = prev - next;
        if (Math.abs(dy) < 12) continue;
        flipAnims.current.get(task.id)?.cancel();
        const down = dy < 0;
        el.style.zIndex = down ? "0" : "2";
        const anim = el.animate(
          down
            ? [
                { transform: `translateY(${dy}px) scale(1)`, opacity: 1 },
                { transform: `translateY(${dy * 0.45}px) scale(0.96)`, opacity: 0.55, offset: 0.55 },
                { transform: "translateY(0) scale(1)", opacity: 1 },
              ]
            : [
                { transform: `translateY(${dy}px) scale(1.03)`, opacity: 1 },
                { transform: "translateY(0) scale(1)", opacity: 1 },
              ],
          { duration: FLIP_MS, easing: FLIP_EASING },
        );
        flipAnims.current.set(task.id, anim);
        anim.onfinish = () => {
          el.style.zIndex = "";
          flipAnims.current.delete(task.id);
        };
      }
    }
    prevTops.current = tops;
  });

  const viewingTask = useMemo(() => {
    if (!viewingTaskId) return null;
    return (
      tasks.find((t) => t.id === viewingTaskId) ??
      inboxTasks.find((t) => t.id === viewingTaskId) ??
      null
    );
  }, [viewingTaskId, tasks, inboxTasks]);

  function openCreate(): void {
    setEditingTask(null);
    setDialogOpen(true);
  }

  function openEdit(task: TaskWithProject): void {
    setEditingTask(task);
    setDialogOpen(true);
  }

  function openDetail(task: TaskWithProject): void {
    setViewingTaskId(task.id);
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
        <h1 className="font-display text-xl font-bold text-forest">Tugas</h1>
        <Button variant="primary" onClick={openCreate}>
          <Plus size={15} aria-hidden />
          Tugas baru
        </Button>
      </div>

      {inboxTasks.length > 0 ? (
        <Card compact className="flex flex-col gap-3">
          <SectionHeader
            title="Pilah Inbox"
            right={<Badge variant="category">{inboxTasks.length} belum dipilah</Badge>}
          />
          <ul className="flex flex-col gap-2">
            {inboxTasks.map((task, i) => (
              <li
                key={task.id}
                style={{ animationDelay: `${Math.min(i, 8) * 45}ms` }}
                onClick={() => openDetail(task)}
                className="task-row-in flex cursor-pointer flex-wrap items-center gap-2 rounded-[var(--radius-control)] bg-sand/40 px-2.5 py-1.5 transition-colors hover:bg-sand/60"
              >
                <button type="button" className="min-w-32 flex-1 truncate text-left text-base text-forest" title={task.title}>{task.title}</button>
                <Button
                  variant="soft"
                  disabled={promote.isPending}
                  onClick={(e) => {
                    e.stopPropagation();
                    promote.mutate({ id: task.id, today });
                  }}
                >
                  Jadikan prioritas
                </Button>
                <Button
                  variant="soft"
                  disabled={moveToToday.isPending}
                  onClick={(e) => {
                    e.stopPropagation();
                    moveToToday.mutate({ id: task.id, today });
                  }}
                >
                  Jadwalkan Hari Ini
                </Button>
                <Button
                  variant="ghost"
                  onClick={(e) => {
                    e.stopPropagation();
                    openEdit(task);
                  }}
                >
                  Edit
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card compact>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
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
          <div className="flex flex-col gap-1">
            <span className="text-sm font-medium text-forest">Urutkan</span>
            <div className="flex items-center gap-1.5">
              <div className="min-w-0 flex-1">
                <Select
                  aria-label="Urutkan berdasarkan"
                  value={sortBy}
                  options={[
                    { value: "dueDate", label: "Tanggal" },
                    { value: "priority", label: "Prioritas" },
                    { value: "importance", label: "Importance" },
                    { value: "estMinutes", label: "Estimasi waktu" },
                    { value: "title", label: "Judul" },
                    { value: "project", label: "Proyek" },
                  ]}
                  onValueChange={setSortBy}
                />
              </div>
              <Tooltip>
                <TooltipTrigger asChild>
                  <IconButton
                    aria-label={sortDir === "asc" ? "Urutan naik (klik untuk balik)" : "Urutan turun (klik untuk balik)"}
                    onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
                    className="h-11 w-11 shrink-0 border border-[var(--color-control-border)] sm:h-9 sm:w-9"
                  >
                    {sortDir === "asc" ? <ArrowUp size={15} aria-hidden /> : <ArrowDown size={15} aria-hidden />}
                  </IconButton>
                </TooltipTrigger>
                <TooltipContent>
                  {sortDir === "asc" ? "Urutan naik (A–Z / Kecil–Besar)" : "Urutan turun (Z–A / Besar–Kecil)"}
                </TooltipContent>
              </Tooltip>
            </div>
          </div>
        </div>
      </Card>

      <Card compact className="flex flex-col gap-3">
        <SectionHeader
          title="Semua tugas"
          right={<div className="flex items-center gap-3">
            {(search || priority !== "ALL" || status !== "all" || projectId !== "ALL") &&
              <button className="text-sm text-sage-strong hover:underline" onClick={() => {setSearch(""); setPriority("ALL"); setStatus("all"); setProjectId("ALL");}}>Hapus filter</button>}
            <Badge variant="category">{sortedTasks.length} tugas</Badge>
          </div>}
        />
        {isPending ? (
          <PanelSkeleton shape="list" label="Memuat tugas…"/>
        ) : isError ? (
          <p className="text-sm text-danger">Gagal memuat tugas.</p>
        ) : sortedTasks.length === 0 ? (
          <EmptyState
            compact
            title="Tidak ada tugas"
            description="Tidak ada tugas yang cocok dengan filter."
          />
        ) : (
          [false, true].map(done => {
              const rows = sortedTasks.filter(task => task.isDone === done);
              return rows.length ? <section className="mt-3" key={String(done)}>
                <h3 className="text-xs text-forest-muted">{done ? "Selesai" : "Aktif"} · {rows.length}</h3>
                <ul className="flex flex-col divide-y divide-sand/70">
            {rows.map((task, i) => (
              <TasksPageRow
                key={task.id}
                task={task}
                index={i}
                today={today}
                onSelect={openDetail}
                onEdit={openEdit}
                onDelete={handleDelete}
                deletePending={deleteTask.isPending}
                rowRef={(el) => {
                  if (el) rowEls.current.set(task.id, el);
                  else rowEls.current.delete(task.id);
                }}
              />
            ))}
          </ul>
              </section> : null;
            })
        )}
      </Card>

      <TaskDetailDialog
        task={viewingTask}
        today={today}
        onOpenChange={(open) => {
          if (!open) setViewingTaskId(null);
        }}
        onEdit={openEdit}
      />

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
