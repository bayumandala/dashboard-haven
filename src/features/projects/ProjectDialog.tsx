import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "../../components/ui/Button";
import { toastCreated, toastWithUndo } from "../../components/ui/createdToast";
import { Dialog } from "../../components/ui/Dialog";
import { RoundCheckbox } from "../../components/ui/RoundCheckbox";
import { Listbox } from "../../components/ui/Select";
import { TextField } from "../../components/ui/TextField";
import { cn } from "../../lib/cn";
import type {
  HealthStatus,
  LifecycleStatus,
  Project,
  ProjectCategory,
} from "../../types/domain";
import { useCreateTask, useSetTaskDone } from "../tasks/useTasks";
import {
  useCreateProject,
  useDeleteProject,
  useProjectTasks,
  useRestoreProject,
  useUpdateProject,
} from "./useProjects";

const CATEGORIES: readonly ProjectCategory[] = ["Kerja", "Pribadi"];
const LIFECYCLES: readonly LifecycleStatus[] = ["Ide", "Aktif", "Ditunda", "Selesai"];
const HEALTHS: readonly HealthStatus[] = ["Aman", "Berisiko", "Terhambat"];

function SelectField<T extends string>({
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
    <div className="flex flex-col gap-1">
      <span className="text-sm font-extrabold text-forest">{label}</span>
      <Listbox
        value={value}
        options={options.map((option) => ({ value: option, label: option }))}
        onValueChange={onChange}
        aria-label={label}
      />
    </div>
  );
}

export interface ProjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project | null;
  focusTaskInput?: boolean;
}

export function ProjectDialog({
  open,
  onOpenChange,
  project,
  focusTaskInput = false,
}: ProjectDialogProps) {
  const createProject = useCreateProject();
  const updateProject = useUpdateProject();
  const deleteProject = useDeleteProject();
  const restoreProject = useRestoreProject();
  const createTask = useCreateTask();
  const setTaskDone = useSetTaskDone();
  const { data: projectTasks } = useProjectTasks(open ? (project?.id ?? null) : null);

  const [name, setName] = useState("");
  const [category, setCategory] = useState<ProjectCategory>("Kerja");
  const [lifecycleStatus, setLifecycleStatus] = useState<LifecycleStatus>("Aktif");
  const [healthStatus, setHealthStatus] = useState<HealthStatus>("Aman");
  const [blockerNote, setBlockerNote] = useState("");
  const [deadline, setDeadline] = useState("");
  const [showError, setShowError] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const taskInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setName(project?.name ?? "");
    setCategory(project?.category ?? "Kerja");
    setLifecycleStatus(project?.lifecycleStatus ?? "Aktif");
    setHealthStatus(project?.healthStatus ?? "Aman");
    setBlockerNote(project?.blockerNote ?? "");
    setDeadline(project?.deadline ?? "");
    setShowError(false);
    setConfirmDelete(false);
    setNewTaskTitle("");
  }, [open, project]);

  useEffect(() => {
    if (open && focusTaskInput && project) {
      taskInputRef.current?.focus();
    }
  }, [open, focusTaskInput, project, projectTasks]);

  async function handleSave() {
    if (!name.trim() || name.trim().length > 200 || blockerNote.length > 140) {
      setShowError(true);
      return;
    }
    setShowError(false);
    const input = {
      name: name.trim(),
      category,
      lifecycleStatus,
      healthStatus,
      blockerNote: blockerNote.trim() || null,
      deadline: deadline || null,
    };
    try {
      if (project) {
        await updateProject.mutateAsync({ id: project.id, patch: input });
        toast.success("Proyek disimpan");
      } else {
        const created = await createProject.mutateAsync(input);
        toastCreated("Proyek dibuat", input.name, () => deleteProject.mutateAsync(created.id));
      }
      onOpenChange(false);
    } catch {
      toast.error("Gagal menyimpan proyek");
    }
  }

  async function handleAddTask(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const title = newTaskTitle.trim();
    if (!title || !project) return;
    try {
      await createTask.mutateAsync({
        title,
        projectId: project.id,
        priority: "Reguler",
        dueDate: null,
      });
      setNewTaskTitle("");
    } catch {
      toast.error("Gagal menambah tugas proyek");
    }
  }

  async function handleDelete() {
    if (!project) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    try {
      await deleteProject.mutateAsync(project.id);
      toastWithUndo("Proyek dihapus", project.name, () => restoreProject.mutateAsync(project.id));
      onOpenChange(false);
    } catch {
      toast.error("Gagal menghapus proyek");
    }
  }

  const isPending = createProject.isPending || updateProject.isPending;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={project ? "Edit Proyek" : "Proyek Baru"}
      description={project ? "Ubah detail proyek." : "Buat proyek baru."}
    >
      <div className="flex flex-col gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSave();
          }}
          className="flex flex-col gap-3"
          noValidate
        >
          <TextField
            label="Nama*"
            labelClassName="font-extrabold"
            aria-required="true"
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={showError && !name.trim() ? "Nama wajib diisi (1-200 karakter)." : undefined}
            placeholder="Nama proyek"
            autoFocus
          />
          <div className="grid grid-cols-2 gap-3">
            <SelectField
              label="Kategori"
              value={category}
              options={CATEGORIES}
              onChange={setCategory}
            />
            <SelectField
              label="Siklus"
              value={lifecycleStatus}
              options={LIFECYCLES}
              onChange={setLifecycleStatus}
            />
          </div>
          <SelectField
            label="Kesehatan"
            value={healthStatus}
            options={HEALTHS}
            onChange={setHealthStatus}
          />
          <TextField
            label="Catatan kendala"
            labelClassName="font-extrabold"
            value={blockerNote}
            onChange={(e) => setBlockerNote(e.target.value)}
            error={
              showError && blockerNote.length > 140
                ? "Maksimal 140 karakter."
                : undefined
            }
            maxLength={140}
            placeholder="Catatan kendala (opsional)"
          />
          <TextField
            label="Deadline"
            labelClassName="font-extrabold"
            type="date"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
          />
        </form>

        {project ? (
          <section className="flex flex-col gap-2 border-t border-sand pt-3">
            <h3 className="text-sm font-extrabold text-forest">Tugas Proyek</h3>
            {projectTasks && projectTasks.length > 0 ? (
              <div className="flex flex-col">
                {projectTasks.map((task) => (
                  <div key={task.id} className="flex min-h-8 items-center gap-2 py-1">
                    <RoundCheckbox
                      checked={task.isDone}
                      disabled={setTaskDone.isPending}
                      aria-label={`Tandai selesai: ${task.title}`}
                      onCheckedChange={(done) =>
                        setTaskDone.mutate({ id: task.id, done })
                      }
                    />
                    <span
                      className={cn(
                        "min-w-0 flex-1 truncate text-sm",
                        task.isDone && "text-forest-muted line-through",
                      )}
                      title={task.title}
                    >
                      {task.title}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-forest-muted">Belum ada tugas proyek.</p>
            )}
            <form onSubmit={handleAddTask} className="flex items-center gap-2">
              <input
                ref={taskInputRef}
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="Tambah tugas proyek…"
                aria-label="Tambah tugas proyek"
                className="h-9 min-w-0 flex-1 rounded-[var(--radius-control)] border border-[var(--color-control-border)] bg-cream px-3 text-sm text-forest placeholder:text-forest-muted"
              />
              <Button type="submit" variant="soft" disabled={createTask.isPending || !newTaskTitle.trim()}>
                Tambah
              </Button>
            </form>
          </section>
        ) : null}

        <div className="mt-1 flex items-center justify-end gap-2">
          {project ? (
            <Button
              type="button"
              variant="danger"
              onClick={handleDelete}
              disabled={deleteProject.isPending}
              className="mr-auto"
            >
              {confirmDelete ? "Yakin? Klik lagi" : "Hapus"}
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            className="font-sans font-extrabold"
            onClick={() => onOpenChange(false)}
          >
            Batal
          </Button>
          <Button
            type="button"
            variant="primary"
            className="font-sans font-extrabold"
            disabled={isPending}
            onClick={() => void handleSave()}
          >
            {project ? "Simpan Proyek" : "Buat Proyek"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
