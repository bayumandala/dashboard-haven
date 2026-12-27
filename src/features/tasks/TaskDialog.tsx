import { useEffect, useId, useState, type FormEvent } from "react";
import { FolderOpen } from "lucide-react";
import { open as openFileDialog } from "@tauri-apps/plugin-dialog";
import { toast } from "sonner";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { TextField } from "../../components/ui/TextField";
import { Listbox } from "../../components/ui/Select";
import { MitSlotsFullError, type TaskPatch } from "../../db/repos/tasksRepo";
import { cn } from "../../lib/cn";
import type {
  Importance,
  LocalDate,
  TaskPriority,
  TaskWithProject,
} from "../../types/domain";
import { toastCreated } from "../../components/ui/createdToast";
import { useCreateTask, useDeleteTask, useUpdateTask } from "./useTasks";
import { useProjectsForSelect } from "../projects/useProjects";

const MIT_FULL_MESSAGE = "Slot MIT penuh (maks 3). Turunkan salah satu dulu.";

export interface TaskDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task: TaskWithProject | null;
  today: LocalDate;
  mitCount?: number;
  isCurrentMit?: boolean;
  initialMit?: boolean;
}

type TaskErrors = Partial<Record<"title" | "priority" | "estMinutes", string>>;

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  describedBy,
}: {
  label: string;
  value: T;
  options: readonly T[];
  onChange: (value: T) => void;
  describedBy?: string;
}) {
  const labelId = useId();
  return (
    <div className="flex flex-col gap-1">
      <span id={labelId} className="text-sm font-semibold text-forest">{label}</span>
      <div role="group" aria-labelledby={labelId} aria-describedby={describedBy} className="flex gap-1">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={value === option}
            onClick={() => onChange(option)}
            className={cn(
              "h-9 min-w-8 rounded-[var(--radius-control)] border px-3 text-sm",
              value === option
                ? "border-[var(--color-sage-strong)] bg-sage text-forest"
                : "border-[var(--color-control-border)] bg-cream text-forest-muted hover:bg-sand/60",
            )}
          >
            {option === "High" ? "Tinggi" : option === "Med" ? "Sedang" : option === "Low" ? "Rendah" : option === "MIT" ? "Utama" : option === "Inbox" ? "Masuk" : option}
          </button>
        ))}
      </div>
    </div>
  );
}

export function TaskDialog({
  open,
  onOpenChange,
  task,
  today,
  mitCount = 0,
  isCurrentMit = false,
  initialMit = false,
}: TaskDialogProps) {
  const createTask = useCreateTask();
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();
  const isEdit = task !== null;
  const { data: projects } = useProjectsForSelect();
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("Reguler");
  const [importance, setImportance] = useState<Importance>("Med");
  const [estMinutes, setEstMinutes] = useState("30");
  const [date, setDate] = useState("");
  const [projectId, setProjectId] = useState("");
  const [folderPath, setFolderPath] = useState("");
  const [errors, setErrors] = useState<TaskErrors>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setTitle(task?.title ?? "");
    setPriority(task?.priority ?? (initialMit ? "MIT" : "Reguler"));
    setImportance(task?.importance ?? "Med");
    setEstMinutes(String(task?.estMinutes ?? 30));
    setDate(task?.dueDate ?? today);
    setProjectId(task?.projectId ?? "");
    setFolderPath(task?.folderPath ?? "");
  }, [open, task, today, initialMit]);

  async function handlePickFolder(): Promise<void> {
    try {
      const selected = await openFileDialog({
        directory: true,
        multiple: false,
        title: "Pilih lokasi folder tugas",
        defaultPath: folderPath.trim() || undefined,
      });
      if (typeof selected === "string" && selected) {
        setFolderPath(selected);
      }
    } catch {
      toast.error("Tidak dapat membuka pemilih folder.");
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const nextErrors: TaskErrors = {};
    const trimmedTitle = title.trim();
    if (!trimmedTitle || trimmedTitle.length > 500) {
      nextErrors.title = "Judul wajib diisi (1-500 karakter).";
    }
    const est = Number(estMinutes);
    if (!Number.isInteger(est) || est < 5 || est > 480 || est % 5 !== 0) {
      nextErrors.estMinutes = "Estimasi harus 5-480 menit, kelipatan 5.";
    }
    if (priority === "MIT" && (!date || date === today) && !isCurrentMit && mitCount >= 3) {
      nextErrors.priority = MIT_FULL_MESSAGE;
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      const form = e.currentTarget;
      requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"], [aria-describedby="task-priority-error"] button')?.focus());
      return;
    }

    const trimmedFolder = folderPath.trim() || null;
    const patch: TaskPatch = {
      title: trimmedTitle,
      priority,
      importance,
      estMinutes: est,
      dueDate: date ? date : priority === "MIT" ? today : null,
      projectId: projectId || null,
      folderPath: trimmedFolder,
    };
    try {
      if (task) {
        await updateTask.mutateAsync({ id: task.id, patch });
        toast.success("Tugas disimpan");
      } else {
        const created = await createTask.mutateAsync({
          title: trimmedTitle,
          priority,
          importance,
          estMinutes: est,
          dueDate: patch.dueDate,
          projectId: patch.projectId,
          folderPath: trimmedFolder,
        });
        toastCreated("Tugas dibuat", trimmedTitle, () => deleteTask.mutateAsync(created.id));
      }
      onOpenChange(false);
    } catch (error) {
      if (error instanceof MitSlotsFullError) {
        setErrors({ priority: MIT_FULL_MESSAGE });
      } else {
        toast.error("Gagal menyimpan tugas");
      }
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={isEdit ? "Edit Tugas" : "Tambah Tugas"}
      description={isEdit ? "Ubah detail tugas." : "Buat tugas baru."}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-3" noValidate>
        <TextField
          label="Judul*"
          labelClassName="font-semibold"
          aria-required="true"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          error={errors.title}
          placeholder="Judul tugas"
          autoFocus
        />
        <Segmented
          label="Prioritas"
          value={priority}
          options={["MIT", "Reguler", "Inbox"] as const}
          onChange={setPriority}
          describedBy={errors.priority ? "task-priority-error" : undefined}
        />
        {errors.priority ? (
          <p id="task-priority-error" role="alert" className="-mt-2 text-xs text-danger">
            {errors.priority}
          </p>
        ) : null}
        <Segmented
          label="Importance"
          value={importance}
          options={["High", "Med", "Low"] as const}
          onChange={setImportance}
        />
        <div className="grid grid-cols-2 gap-3">
          <TextField
            label="Estimasi (menit)"
            labelClassName="font-semibold"
            type="number"
            min={5}
            max={480}
            step={5}
            value={estMinutes}
            onChange={(e) => setEstMinutes(e.target.value)}
            error={errors.estMinutes}
          />
          <TextField
            label="Tanggal"
            labelClassName="font-semibold"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-sm font-semibold text-forest">Proyek</span>
          <Listbox
            value={projectId}
            options={[
              { value: "", label: "Tanpa proyek" },
              ...(projects ?? []).map((project) => ({
                value: project.id,
                label: project.name,
              })),
            ]}
            onValueChange={setProjectId}
            aria-label="Proyek"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="task-folder-path" className="text-sm font-semibold text-forest">
            Lokasi Folder (opsional)
          </label>
          <div className="flex items-center gap-2">
            <input
              id="task-folder-path"
              type="text"
              value={folderPath}
              onChange={(e) => setFolderPath(e.target.value)}
              placeholder="Contoh: D:\Kerja\Proyek-A"
              className="h-11 sm:h-9 min-w-0 flex-1 rounded-[var(--radius-control)] border border-[var(--color-control-border)] bg-cream px-3 text-sm text-forest placeholder:text-forest-muted"
            />
            <Button type="button" variant="soft" onClick={() => void handlePickFolder()}>
              <FolderOpen size={15} aria-hidden />
              Pilih
            </Button>
          </div>
        </div>
        <div className="mt-1 flex items-center justify-end gap-2">
          <Button type="button" variant="ghost" className="font-sans font-semibold" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button
            type="submit"
            variant="primary"
            className="font-sans font-semibold"
            disabled={updateTask.isPending || createTask.isPending}
          >
            {isEdit ? "Simpan Tugas" : "Tambah Tugas"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
