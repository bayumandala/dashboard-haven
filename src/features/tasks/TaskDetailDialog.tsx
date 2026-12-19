import { useEffect, useState } from "react";
import { Calendar, Clock, FolderKanban, FolderOpen, Pencil, Save } from "lucide-react";
import { openPath } from "@tauri-apps/plugin-opener";
import { toast } from "sonner";
import { Badge, type BadgeProps } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { IconButton } from "../../components/ui/IconButton";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/Tooltip";
import { formatLongId } from "../../lib/dates";
import type { LocalDate, TaskPriority, TaskWithProject } from "../../types/domain";
import { useUpdateTask } from "./useTasks";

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

export interface TaskDetailDialogProps {
  task: TaskWithProject | null;
  today: LocalDate;
  onOpenChange: (open: boolean) => void;
  onEdit: (task: TaskWithProject) => void;
}

export function TaskDetailDialog({
  task,
  today,
  onOpenChange,
  onEdit,
}: TaskDetailDialogProps) {
  const updateTask = useUpdateTask();
  const [note, setNote] = useState("");

  useEffect(() => {
    setNote(task?.note ?? "");
  }, [task?.id, task?.note]);

  if (!task) return null;

  const isOverdue = !task.isDone && task.dueDate !== null && task.dueDate < today;
  const savedNote = task.note ?? "";
  const noteDirty = note.trim() !== savedNote.trim();

  async function handleSaveNote(): Promise<void> {
    if (!task) return;
    try {
      const cleaned = note.trim() || null;
      await updateTask.mutateAsync({ id: task.id, patch: { note: cleaned } });
      toast.success("Catatan disimpan");
    } catch {
      toast.error("Gagal menyimpan catatan");
    }
  }

  async function handleOpenFolder(folderPath: string): Promise<void> {
    try {
      await openPath(folderPath);
    } catch {
      toast.error("Gagal membuka folder. Pastikan lokasi folder valid.");
    }
  }

  const descriptionParts: string[] = [
    task.isDone ? "Selesai" : isOverdue ? "Overdue" : "Belum selesai",
    task.dueDate ? formatLongId(task.dueDate) : "Tanpa tenggat",
  ];

  return (
    <Dialog
      open
      onOpenChange={onOpenChange}
      title={task.title}
      description={descriptionParts.join(" · ")}
      headerActions={
        <Tooltip>
          <TooltipTrigger asChild>
            <IconButton
              aria-label="Edit tugas"
              onClick={() => {
                onOpenChange(false);
                onEdit(task);
              }}
            >
              <Pencil size={17} aria-hidden />
            </IconButton>
          </TooltipTrigger>
          <TooltipContent side="bottom">Edit tugas</TooltipContent>
        </Tooltip>
      }
    >
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant={PRIORITY_BADGE[task.priority]}>{task.priority}</Badge>
          <Badge variant={IMPORTANCE_BADGE[task.importance]}>{task.importance}</Badge>
          {task.isDone ? (
            <Badge variant="low">Selesai</Badge>
          ) : isOverdue ? (
            <Badge variant="danger">Overdue</Badge>
          ) : null}
          {task.projectName ? (
            <Badge
              variant={
                task.projectCategory === "Kerja"
                  ? "kerja"
                  : task.projectCategory === "Pribadi"
                    ? "pribadi"
                    : "category"
              }
            >
              {task.projectName}
            </Badge>
          ) : null}
        </div>

        <div className="grid gap-2 rounded-[var(--radius-control)] border border-sand bg-sand/25 p-3 text-sm sm:grid-cols-2">
          <div className="flex items-center gap-2 text-forest">
            <Calendar size={15} aria-hidden className="shrink-0 text-forest-muted" />
            <span className="text-forest-muted">Tanggal:</span>
            <span className="font-medium tabular-nums">
              {task.dueDate ? formatLongId(task.dueDate) : "Tanpa tenggat"}
            </span>
          </div>
          <div className="flex items-center gap-2 text-forest">
            <Clock size={15} aria-hidden className="shrink-0 text-forest-muted" />
            <span className="text-forest-muted">Waktu:</span>
            <span className="font-medium tabular-nums">
              {task.estMinutes}m est · {task.actualMinutes}m aktual
            </span>
          </div>
          {task.projectName ? (
            <div className="flex items-center gap-2 text-forest sm:col-span-2">
              <FolderKanban size={15} aria-hidden className="shrink-0 text-forest-muted" />
              <span className="text-forest-muted">Proyek:</span>
              <span className="truncate font-medium">{task.projectName}</span>
            </div>
          ) : null}
          {task.folderPath ? (
            <div className="flex flex-wrap items-center gap-2 text-forest sm:col-span-2">
              <FolderOpen size={15} aria-hidden className="shrink-0 text-forest-muted" />
              <span className="text-forest-muted">Folder:</span>
              <span
                className="min-w-0 flex-1 truncate font-mono text-xs text-forest"
                title={task.folderPath}
              >
                {task.folderPath}
              </span>
              <Button
                type="button"
                variant="soft"
                onClick={() => void handleOpenFolder(task.folderPath as string)}
              >
                Buka Folder
              </Button>
            </div>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="task-detail-note" className="text-sm font-extrabold text-forest">
            Catatan
          </label>
          <textarea
            id="task-detail-note"
            rows={4}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Tambahkan catatan, checklist singkat, atau referensi untuk tugas ini…"
            className="min-h-24 w-full resize-y rounded-[var(--radius-control)] border border-[var(--color-control-border)] bg-cream px-3 py-2 text-sm text-forest placeholder:text-forest-muted"
          />
          <div className="flex items-center justify-end gap-2">
            {noteDirty ? (
              <Button
                type="button"
                variant="ghost"
                disabled={updateTask.isPending}
                onClick={() => setNote(savedNote)}
              >
                Batal
              </Button>
            ) : null}
            <Button
              type="button"
              variant="primary"
              disabled={!noteDirty || updateTask.isPending}
              onClick={() => void handleSaveNote()}
            >
              <Save size={14} aria-hidden />
              Simpan Catatan
            </Button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
