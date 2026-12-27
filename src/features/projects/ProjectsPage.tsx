import { PanelSkeleton } from "../../components/ui/PanelSkeleton";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { ArrowUp, MoreHorizontal, Plus } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { toastWithUndo } from "../../components/ui/createdToast";
import { EmptyState } from "../../components/ui/EmptyState";
import { IconButton } from "../../components/ui/IconButton";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/Popover";
import { RoundCheckbox } from "../../components/ui/RoundCheckbox";
import { SectionHeader } from "../../components/ui/SectionHeader";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { TrashDialog } from "../../components/ui/TrashDialog";
import { useToday } from "../../hooks/useToday";
import { cn } from "../../lib/cn";
import { deadlineLabel } from "../../lib/projectMath";
import type {
  HealthStatus,
  ID,
  LifecycleStatus,
  Project,
  ProjectCardData,
  Task,
  TaskWithProject,
} from "../../types/domain";
import type { ProjectFilter } from "../../db/repos/projectsRepo";
import { TaskDetailDialog } from "../tasks/TaskDetailDialog";
import { TaskDialog } from "../tasks/TaskDialog";
import {
  useCreateTask,
  useDeleteTask,
  useMoveTaskToToday,
  useRestoreTask,
  useSetTaskDone,
  useTodayTasks,
} from "../tasks/useTasks";
import { ProjectDialog } from "./ProjectDialog";
import {
  useDeletedProjects,
  usePermanentDeleteProject,
  useProjectsByLifecycle,
  useProjectTasks,
  useRestoreProject,
} from "./useProjects";

const LIFECYCLE_FILTERS: readonly (LifecycleStatus | "Semua")[] = [
  "Semua",
  "Aktif",
  "Ide",
  "Ditunda",
  "Selesai",
];
const CATEGORY_FILTERS: readonly ProjectFilter[] = ["Semua", "Kerja", "Pribadi"];

const HEALTH_BADGE: Record<HealthStatus, string> = {
  Aman: "bg-sage-soft text-forest",
  Berisiko: "bg-warn-soft text-forest",
  Terhambat: "bg-danger-soft text-danger",
};

const DEADLINE_TONE = {
  muted: "text-forest-muted",
  warn: "text-warn-text",
  danger: "text-danger",
} as const;

function PillGroup<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly T[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-forest-muted">{label}</span>
      <SegmentedControl
        aria-label={label}
        size="sm"
        value={value}
        options={options.map((option) => ({ value: option, label: option }))}
        onValueChange={onChange}
      />
    </div>
  );
}

function ProgressBar({ pct }: { pct: number }) {
  const clamped = Math.min(100, Math.max(0, pct));
  return (
    <div
      className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-sand"
      role="progressbar"
      aria-label="Progres proyek"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="progress-fill h-full w-full rounded-full bg-sage-strong"
        style={
          {
            transform: `scaleX(${clamped / 100})`,
            "--progress": clamped / 100,
          } as CSSProperties
        }
      />
    </div>
  );
}

const TOGGLE_DELAY_MS = 450;
const FLIP_MS = 380;
const FLIP_EASING = "cubic-bezier(0.22, 1, 0.36, 1)";

function ProjectTaskRow({
  task,
  index,
  today,
  onSelect,
  onEdit,
  onDelete,
  onMoveToToday,
  movePending,
  deletePending,
  rowRef,
}: {
  task: Task;
  index: number;
  today: string;
  onSelect: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  onMoveToToday: (task: Task) => void;
  movePending: boolean;
  deletePending: boolean;
  rowRef: (el: HTMLLIElement | null) => void;
}) {
  const setTaskDone = useSetTaskDone();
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

  function handleCheckedChange(done: boolean): void {
    if (pendingDone !== null || done === task.isDone) return;
    setPendingDone(done);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    completeTimer.current = setTimeout(
      () => {
        setTaskDone.mutate(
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
          disabled={setTaskDone.isPending || pendingDone !== null}
          aria-label={`Tandai selesai: ${task.title}`}
          onCheckedChange={handleCheckedChange}
        />
      </span>
      <button type="button" title={task.title} className={cn("min-w-32 flex-1 text-left text-base font-medium leading-snug", effectiveDone && "text-forest-muted line-through")}
        onClick={e => { e.stopPropagation(); onSelect(task); }}>
        <span className="line-clamp-2 break-words">{task.title}</span>
      </button>
      <Badge
        variant={task.priority === "MIT" ? "high" : task.priority === "Reguler" ? "med" : "category"}
      >
        {task.priority}
      </Badge>
      <span className="text-xs tabular-nums text-forest-muted">
        {task.dueDate ?? "Tanpa tenggat"}
      </span>
      {!effectiveDone && task.dueDate !== today ? (
        <Button
          variant="soft"
          disabled={movePending}
          onClick={(e) => {
            e.stopPropagation();
            onMoveToToday(task);
          }}
        >
          <ArrowUp size={14} aria-hidden />
          Hari Ini
        </Button>
      ) : !effectiveDone && task.dueDate === today ? (
        <span className="text-xs text-forest-muted">Hari ini</span>
      ) : null}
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
        <PopoverContent className="w-36 p-1" align="end" onClick={(e) => e.stopPropagation()}>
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

export function ProjectsPage() {
  const today = useToday();
  const [lifecycle, setLifecycle] = useState<LifecycleStatus | "Semua">("Semua");
  const [category, setCategory] = useState<ProjectFilter>("Semua");
  const [selectedId, setSelectedId] = useState<ID | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [taskDialogOpen, setTaskDialogOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskWithProject | null>(null);
  const [viewingTaskId, setViewingTaskId] = useState<ID | null>(null);

  const { data: projects = [], isPending, isError } = useProjectsByLifecycle(lifecycle, category);
  const selected: ProjectCardData | null =
    projects.find((p) => p.id === selectedId) ?? projects[0] ?? null;
  const { data: projectTasks = [], isPending: tasksPending, isError: tasksError } =
    useProjectTasks(selected?.id ?? null);
  const { data: todayData } = useTodayTasks(today);
  const moveToToday = useMoveTaskToToday();
  const createTask = useCreateTask();
  const deleteTask = useDeleteTask();
  const restoreTask = useRestoreTask();
  const { data: deletedProjects = [] } = useDeletedProjects();
  const restoreProject = useRestoreProject();
  const permanentDeleteProject = usePermanentDeleteProject();

  const taskRowEls = useRef(new Map<string, HTMLLIElement>());
  const taskPrevTops = useRef(new Map<string, number>());
  const taskFlipAnims = useRef(new Map<string, Animation>());

  useLayoutEffect(() => {
    const tops = new Map<string, number>();
    for (const [id, el] of taskRowEls.current) tops.set(id, el.offsetTop);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      for (const task of projectTasks) {
        const el = taskRowEls.current.get(task.id);
        const prev = taskPrevTops.current.get(task.id);
        const next = tops.get(task.id);
        if (!el || prev === undefined || next === undefined) continue;
        const dy = prev - next;
        if (Math.abs(dy) < 12) continue;
        taskFlipAnims.current.get(task.id)?.cancel();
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
        taskFlipAnims.current.set(task.id, anim);
        anim.onfinish = () => {
          el.style.zIndex = "";
          taskFlipAnims.current.delete(task.id);
        };
      }
    }
    taskPrevTops.current = tops;
  });

  function toTaskWithProject(task: Task): TaskWithProject {
    return {
      ...task,
      projectName: selected?.name ?? null,
      projectCategory: selected?.category ?? null,
    };
  }

  const viewingTask = useMemo(() => {
    if (!viewingTaskId) return null;
    const found = projectTasks.find((t) => t.id === viewingTaskId);
    return found ? toTaskWithProject(found) : null;
  }, [viewingTaskId, projectTasks, selected?.name, selected?.category]);

  function openTaskEdit(task: TaskWithProject): void {
    setEditingTask(task);
    setTaskDialogOpen(true);
  }

  function handleTaskDialogOpenChange(open: boolean): void {
    setTaskDialogOpen(open);
    if (!open) setEditingTask(null);
  }

  function handleDeleteTask(task: Task): void {
    deleteTask.mutate(task.id, {
      onSuccess: () =>
        toastWithUndo("Tugas dihapus", task.title, () => restoreTask.mutateAsync(task.id)),
      onError: () => toast.error("Gagal menghapus tugas"),
    });
  }

  const isCurrentMit = editingTask
    ? (todayData?.mits.some((t) => t.id === editingTask.id) ?? false)
    : false;

  function openCreate(): void {
    setEditingProject(null);
    setDialogOpen(true);
  }

  function openEdit(project: ProjectCardData): void {
    setEditingProject(project);
    setDialogOpen(true);
  }

  function handleDialogOpenChange(open: boolean): void {
    setDialogOpen(open);
    if (!open) setEditingProject(null);
  }

  async function handleAddTask(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    const title = newTaskTitle.trim();
    if (!title || !selected) return;
    try {
      await createTask.mutateAsync({
        title,
        projectId: selected.id,
        priority: "Reguler",
        dueDate: null,
      });
      setNewTaskTitle("");
    } catch {
      toast.error("Gagal menambah tugas proyek");
    }
  }

  const selectedDeadline = selected ? deadlineLabel(selected.deadline, today) : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-xl font-bold text-forest">Proyek</h1>
        <Button variant="primary" onClick={openCreate}>
          <Plus size={15} aria-hidden />
          Proyek baru
        </Button>
      </div>

      <Card compact>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-6">
          <PillGroup
            label="Siklus hidup"
            value={lifecycle}
            options={LIFECYCLE_FILTERS}
            onChange={setLifecycle}
          />
          <PillGroup
            label="Kategori"
            value={category}
            options={CATEGORY_FILTERS}
            onChange={setCategory}
          />
        </div>
      </Card>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="project-list flex min-w-0 flex-col gap-3">
          {isPending ? (
            <PanelSkeleton shape="projects" label="Memuat proyek…"/>
          ) : isError ? (
            <p className="text-sm text-danger">Gagal memuat proyek.</p>
          ) : projects.length === 0 ? (
            <Card>
              <EmptyState
                compact
                title="Tidak ada proyek"
                description="Tidak ada proyek yang cocok dengan filter."
                action={
                  <Button variant="soft" onClick={openCreate}>
                    + Proyek baru
                  </Button>
                }
              />
            </Card>
          ) : (
            projects.map((project, i) => {
              const label = deadlineLabel(project.deadline, today);
              const isSelected = selected !== null && project.id === selected.id;
              return (
                <button
                  key={project.id}
                  type="button"
                  aria-pressed={isSelected}
                  aria-controls="project-detail"
                  onClick={() => {
                    setSelectedId(project.id);
                    if (window.matchMedia("(max-width:1023px)").matches) requestAnimationFrame(() => document.getElementById("project-detail")?.focus());
                  }}
                  style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}
                  className={cn(
                    "pressable task-row-in flex flex-col gap-2 rounded-[var(--radius-card)] border border-sand bg-cream p-3.5 text-left shadow-[var(--shadow-card)] transition-colors hover:bg-sand/25",
                    isSelected && "bg-sage-mist border-l-4 border-l-sage-strong",
                  )}
                >
                  <div className="flex min-w-0 items-center justify-between gap-2">
                    <span className="min-w-0 flex-1 line-clamp-2 break-words font-display text-md font-semibold text-forest" title={project.name}>
                      {project.name}
                    </span>
                    <span
                      className={cn(
                        "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs",
                        HEALTH_BADGE[project.healthStatus],
                      )}
                    >
                      {project.healthStatus}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant={project.category === "Kerja" ? "kerja" : "pribadi"}>
                      {project.category}
                    </Badge>
                    <Badge variant="category">{project.lifecycleStatus}</Badge>
                    {label ? (
                      <span className={cn("text-xs font-medium tabular-nums", DEADLINE_TONE[label.tone])}>
                        {label.text}
                        {project.deadline ? ` · ${project.deadline}` : ""}
                      </span>
                    ) : project.deadline ? (
                      <span className="text-xs text-forest-muted">{project.deadline}</span>
                    ) : null}
                  </div>
                  <div className="flex min-w-0 items-center gap-2">
                    <ProgressBar pct={project.progressPct} />
                    <span className="shrink-0 text-xs font-semibold tabular-nums text-forest">
                      {project.progressPct}% · {project.doneTasks}/{project.totalTasks} tugas
                    </span>
                  </div>
                  {project.blockerNote ? (
                    <p className="truncate text-sm italic text-forest-muted" title={project.blockerNote}>
                      {project.blockerNote}
                    </p>
                  ) : null}
                  {project.nextAction ? (
                    <p className="truncate text-xs text-forest" title={project.nextAction.title}>
                      Next: {project.nextAction.title}
                    </p>
                  ) : null}
                </button>
              );
            })
          )}
        </div>

        <section id="project-detail" tabIndex={-1} aria-label="Detail proyek" className="min-w-0 scroll-mt-4">
        <Card className="flex flex-col gap-3">
          {selected ? (
            <>
              <SectionHeader
                className="sticky top-[var(--topbar-h)] z-[1] bg-cream py-2"
                title={selected.name}
                titleClassName="text-lg leading-snug"
                right={
                  <div className="flex shrink-0 flex-wrap gap-1.5">
                    <Button variant="soft" onClick={() => openEdit(selected)}>
                      Ubah proyek
                    </Button>
                  </div>
                }
              />
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant={selected.category === "Kerja" ? "kerja" : "pribadi"}>
                  {selected.category}
                </Badge>
                <Badge variant="category">{selected.lifecycleStatus}</Badge>
                <span
                  className={cn(
                    "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs",
                    HEALTH_BADGE[selected.healthStatus],
                  )}
                >
                  {selected.healthStatus}
                </span>
                {selectedDeadline ? (
                  <span className={cn("text-xs font-medium tabular-nums", DEADLINE_TONE[selectedDeadline.tone])}>
                    Tenggat: {selected.deadline} ({selectedDeadline.text})
                  </span>
                ) : selected.deadline ? (
                  <span className="text-xs text-forest-muted">Tenggat: {selected.deadline}</span>
                ) : (
                  <span className="text-xs text-forest-muted">Tanpa tenggat</span>
                )}
              </div>
              <div className="flex min-w-0 items-center gap-2">
                <ProgressBar pct={selected.progressPct} />
                <span className="shrink-0 text-xs font-semibold tabular-nums text-forest">
                  {selected.progressPct}% · {selected.doneTasks}/{selected.totalTasks} tugas selesai
                </span>
              </div>
              {selected.blockerNote ? (
                <p className="rounded-xl bg-warn-soft p-3 text-sm text-warn-text">Terhambat · {selected.blockerNote}</p>
              ) : null}
              {selected.nextAction ? (
                <p className="rounded-xl bg-sage-mist p-3 text-base font-semibold text-forest" title={selected.nextAction.title}>
                  <span className="mb-1 block text-xs text-sage-strong">Langkah berikutnya</span>{selected.nextAction.title}
                </p>
              ) : null}

              <form onSubmit={handleAddTask} className="flex items-center gap-2">
                <input
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="Tambah tugas proyek…"
                  aria-label="Tambah tugas proyek"
                  className="h-11 sm:h-9 min-w-0 flex-1 rounded-[var(--radius-control)] border border-[var(--color-control-border)] bg-cream px-3 text-sm text-forest placeholder:text-forest-muted"
                />
                <Button type="submit" variant="primary" disabled={createTask.isPending || !newTaskTitle.trim()}>
                  <Plus size={15} aria-hidden />
                  Tambah Tugas
                </Button>
              </form>

              <div className="border-t border-sand pt-3">
                <SectionHeader
                  title="Tugas proyek"
                  right={<Badge variant="category">{projectTasks.length} tugas</Badge>}
                />
                {tasksPending ? (
                  <PanelSkeleton shape="projects" label="Memuat tugas proyek…"/>
                ) : tasksError ? (
                  <p className="mt-2 text-sm text-danger">Gagal memuat tugas proyek.</p>
                ) : projectTasks.length === 0 ? (
                  <p className="mt-2 text-sm text-forest-muted">Belum ada tugas proyek.</p>
                ) : (
                  [false, true].map(done => {
              const rows = projectTasks.filter(task => task.isDone === done);
              return rows.length ? <section className="mt-3" key={String(done)}>
                <h3 className="text-xs text-forest-muted">{done ? "Selesai" : "Aktif"} · {rows.length}</h3>
                <ul className="mt-2 flex flex-col divide-y divide-sand/70">
                    {rows.map((task, i) => (
                      <ProjectTaskRow
                        key={task.id}
                        task={task}
                        index={i}
                        today={today}
                        onSelect={(t) => setViewingTaskId(t.id)}
                        onEdit={(t) => openTaskEdit(toTaskWithProject(t))}
                        onDelete={handleDeleteTask}
                        onMoveToToday={(t) => moveToToday.mutate({ id: t.id, today })}
                        movePending={moveToToday.isPending}
                        deletePending={deleteTask.isPending}
                        rowRef={(el) => {
                          if (el) taskRowEls.current.set(task.id, el);
                          else taskRowEls.current.delete(task.id);
                        }}
                      />
                    ))}
                  </ul>
              </section> : null;
            })
                )}
              </div>
            </>
          ) : (
            <EmptyState
              title="Pilih proyek"
              description="Pilih proyek di daftar untuk melihat detail dan tugas anaknya."
            />
          )}
        </Card>
        </section>
      </div>

      <ProjectDialog
        open={dialogOpen}
        onOpenChange={handleDialogOpenChange}
        project={editingProject}
      />

      <TaskDetailDialog
        task={viewingTask}
        today={today}
        onOpenChange={(open) => {
          if (!open) setViewingTaskId(null);
        }}
        onEdit={openTaskEdit}
      />

      <TaskDialog
        open={taskDialogOpen}
        onOpenChange={handleTaskDialogOpenChange}
        task={editingTask}
        today={today}
        mitCount={todayData?.mits.length ?? 0}
        isCurrentMit={isCurrentMit}
      />

      <div className="flex justify-end pt-2">
        <TrashDialog
          label="Sampah Proyek"
          description="Pulihkan proyek yang terhapus atau hapus secara permanen."
          items={deletedProjects.map((project) => ({
            id: project.id,
            title: project.name,
            meta: `${project.category} · ${project.lifecycleStatus}`,
            deletedAt: project.deletedAt,
          }))}
          onRestore={(id) =>
            restoreProject.mutate(id, {
              onSuccess: () => toast.success("Proyek dipulihkan"),
              onError: () => toast.error("Gagal memulihkan proyek"),
            })
          }
          onPermanentDelete={(id) =>
            permanentDeleteProject.mutate(id, {
              onSuccess: () => toast.success("Proyek dihapus permanen"),
              onError: () => toast.error("Gagal menghapus proyek secara permanen"),
            })
          }
          busy={restoreProject.isPending || permanentDeleteProject.isPending}
        />
      </div>
    </div>
  );
}

export default ProjectsPage;
