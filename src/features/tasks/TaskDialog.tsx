import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { TextField } from "../../components/ui/TextField";
import { MitSlotsFullError, type TaskPatch } from "../../db/repos/tasksRepo";
import { cn } from "../../lib/cn";
import type {
  Importance,
  LocalDate,
  TaskPriority,
  TaskWithProject,
} from "../../types/domain";
import { useUpdateTask } from "./useTasks";
import { useProjectsForSelect } from "../projects/useProjects";

const MIT_FULL_MESSAGE = "Slot MIT penuh (maks 3). Turunkan salah satu dulu.";

export interface TaskDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task: TaskWithProject | null;
  today: LocalDate;
  mitCount?: number;
  isCurrentMit?: boolean;
}

type TaskErrors = Partial<Record<"title" | "priority" | "estMinutes", string>>;

function Segmented<T extends string>({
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
      <span className="text-sm font-medium text-forest">{label}</span>
      <div className="flex gap-1">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={value === option}
            onClick={() => onChange(option)}
            className={cn(
              "h-9 min-w-8 rounded-[var(--radius-control)] border px-3 text-sm",
              value === option
                ? "border-sage bg-sage text-forest"
                : "border-sand bg-cream text-forest-muted hover:bg-sand/60",
            )}
          >
            {option}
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
}: TaskDialogProps) {
  const updateTask = useUpdateTask();
  const { data: projects } = useProjectsForSelect();
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("Reguler");
  const [importance, setImportance] = useState<Importance>("Med");
  const [estMinutes, setEstMinutes] = useState("30");
  const [date, setDate] = useState("");
  const [projectId, setProjectId] = useState("");
  const [errors, setErrors] = useState<TaskErrors>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setTitle(task?.title ?? "");
    setPriority(task?.priority ?? "Reguler");
    setImportance(task?.importance ?? "Med");
    setEstMinutes(String(task?.estMinutes ?? 30));
    setDate(task?.dueDate ?? "");
    setProjectId(task?.projectId ?? "");
  }, [open, task]);

  if (!task) return null;
  const currentTask = task;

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
    if (priority === "MIT" && !isCurrentMit && mitCount >= 3) {
      nextErrors.priority = MIT_FULL_MESSAGE;
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const patch: TaskPatch = {
      title: trimmedTitle,
      priority,
      importance,
      estMinutes: est,
      dueDate: date ? date : priority === "MIT" ? today : null,
      projectId: projectId || null,
    };
    try {
      await updateTask.mutateAsync({ id: currentTask.id, patch });
      toast.success("Tugas disimpan");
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
      title="Edit Tugas"
      description="Ubah detail tugas."
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-3" noValidate>
        <TextField
          label="Judul*"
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
        />
        {errors.priority ? (
          <p className="-mt-2 text-xs text-danger">{errors.priority}</p>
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
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-forest">Proyek</span>
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="h-9 w-full rounded-[var(--radius-control)] border border-sand bg-cream px-3 text-sm text-forest"
          >
            <option value="">— Tanpa proyek —</option>
            {(projects ?? []).map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </label>
        <div className="mt-1 flex items-center justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button type="submit" variant="primary" disabled={updateTask.isPending}>
            Simpan Tugas
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
