import { useState, type CSSProperties, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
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
} from "../../types/domain";
import type { ProjectFilter } from "../../db/repos/projectsRepo";
import {
  useCreateTask,
  useMoveTaskToToday,
  useSetTaskDone,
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
      className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-sand"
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

export function ProjectsPage() {
  const today = useToday();
  const [lifecycle, setLifecycle] = useState<LifecycleStatus | "Semua">("Semua");
  const [category, setCategory] = useState<ProjectFilter>("Semua");
  const [selectedId, setSelectedId] = useState<ID | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState("");

  const { data: projects = [], isPending, isError } = useProjectsByLifecycle(lifecycle, category);
  const selected: ProjectCardData | null =
    projects.find((p) => p.id === selectedId) ?? projects[0] ?? null;
  const { data: projectTasks = [], isPending: tasksPending, isError: tasksError } =
    useProjectTasks(selected?.id ?? null);
  const setTaskDone = useSetTaskDone();
  const moveToToday = useMoveTaskToToday();
  const createTask = useCreateTask();
  const { data: deletedProjects = [] } = useDeletedProjects();
  const restoreProject = useRestoreProject();
  const permanentDeleteProject = usePermanentDeleteProject();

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
        <h1 className="font-display text-xl font-bold text-forest">Projects</h1>
        <Button variant="primary" onClick={openCreate}>
          <Plus size={15} aria-hidden />
          Proyek Baru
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
        <div className="flex flex-col gap-3">
          {isPending ? (
            <p className="text-sm text-forest-muted">Memuat proyek…</p>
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
                    + Proyek Baru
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
                  onClick={() => setSelectedId(project.id)}
                  style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}
                  className={cn(
                    "pressable task-row-in flex flex-col gap-2 rounded-[var(--radius-card)] border border-sand bg-cream p-3.5 text-left shadow-[var(--shadow-card)] transition-colors hover:bg-sand/25",
                    isSelected && "ring-2 ring-sage-strong",
                  )}
                >
                  <div className="flex min-w-0 items-center justify-between gap-2">
                    <span className="min-w-0 flex-1 truncate font-display text-md font-semibold text-forest" title={project.name}>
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

        <Card className="flex flex-col gap-3">
          {selected ? (
            <>
              <SectionHeader
                title={selected.name}
                titleClassName="text-md"
                right={
                  <div className="flex shrink-0 flex-wrap gap-1.5">
                    <Button variant="soft" onClick={() => openEdit(selected)}>
                      Edit Proyek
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
                <p className="text-sm italic text-forest-muted">{selected.blockerNote}</p>
              ) : null}
              {selected.nextAction ? (
                <p className="truncate text-sm text-forest" title={selected.nextAction.title}>
                  Langkah berikutnya: {selected.nextAction.title}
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
                  title="Tugas Proyek"
                  right={<Badge variant="category">{projectTasks.length} tugas</Badge>}
                />
                {tasksPending ? (
                  <p className="mt-2 text-sm text-forest-muted">Memuat tugas proyek…</p>
                ) : tasksError ? (
                  <p className="mt-2 text-sm text-danger">Gagal memuat tugas proyek.</p>
                ) : projectTasks.length === 0 ? (
                  <p className="mt-2 text-sm text-forest-muted">Belum ada tugas proyek.</p>
                ) : (
                  <ul className="mt-2 flex flex-col divide-y divide-sand/70">
                    {projectTasks.map((task, i) => (
                      <li
                        key={task.id}
                        style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}
                        className="task-row-in flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] px-2 py-2 transition-colors hover:bg-sand/30"
                      >
                        <RoundCheckbox
                          checked={task.isDone}
                          disabled={setTaskDone.isPending}
                          aria-label={`Tandai selesai: ${task.title}`}
                          onCheckedChange={(done) => setTaskDone.mutate({ id: task.id, done })}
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
                        <Badge
                          variant={task.priority === "MIT" ? "high" : task.priority === "Reguler" ? "med" : "category"}
                        >
                          {task.priority}
                        </Badge>
                        <span className="text-xs tabular-nums text-forest-muted">
                          {task.dueDate ?? "Tanpa tenggat"}
                        </span>
                        {!task.isDone && task.dueDate !== today ? (
                          <Button
                            variant="soft"
                            disabled={moveToToday.isPending}
                            onClick={() => moveToToday.mutate({ id: task.id, today })}
                          >
                            Angkat ke Hari Ini
                          </Button>
                        ) : !task.isDone && task.dueDate === today ? (
                          <span className="text-xs text-forest-muted">Hari ini</span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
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
      </div>

      <ProjectDialog
        open={dialogOpen}
        onOpenChange={handleDialogOpenChange}
        project={editingProject}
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
