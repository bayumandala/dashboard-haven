import { useState } from "react";
import { toast } from "sonner";
import { Card } from "../../components/ui/Card";
import { Collapsible } from "../../components/ui/Collapsible";
import { toastWithUndo } from "../../components/ui/createdToast";
import { cn } from "../../lib/cn";
import type { ID, LocalDate, TaskWithProject } from "../../types/domain";
import { TaskRow } from "./TaskRow";
import { useDeleteTask, useMoveTaskToToday, useRestoreTask } from "./useTasks";

export interface InboxTasksProps {
  tasks: TaskWithProject[];
  today: LocalDate;
  onEdit: (task: TaskWithProject) => void;
  onSelect?: (task: TaskWithProject) => void;
}

export function InboxTasks({ tasks, today, onEdit, onSelect }: InboxTasksProps) {
  const [expanded, setExpanded] = useState(false);
  const [open, setOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<ID>>(() => new Set());
  const moveToToday = useMoveTaskToToday();
  const deleteTask = useDeleteTask();
  const restoreTask = useRestoreTask();

  const visibleSelectedIds = tasks.filter((t) => selectedIds.has(t.id)).map((t) => t.id);
  const allSelected = tasks.length > 0 && visibleSelectedIds.length === tasks.length;
  const isBulkPending = moveToToday.isPending || deleteTask.isPending;

  function toggleSelect(id: ID, checked: boolean): void {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function clearSelection(): void {
    setSelectedIds(new Set());
  }

  async function handleMoveSelected(): Promise<void> {
    if (visibleSelectedIds.length === 0 || isBulkPending) return;
    try {
      await Promise.all(visibleSelectedIds.map((id) => moveToToday.mutateAsync({ id, today })));
      clearSelection();
      toast.success("Dipindahkan ke hari ini");
    } catch {
      toast.error("Gagal memindahkan tugas");
    }
  }

  async function handleDeleteSelected(): Promise<void> {
    if (visibleSelectedIds.length === 0 || isBulkPending) return;
    try {
      const deletedIds = visibleSelectedIds;
      await Promise.all(deletedIds.map((id) => deleteTask.mutateAsync(id)));
      clearSelection();
      toastWithUndo("Item inbox dihapus", `${deletedIds.length} item`, () =>
        Promise.all(deletedIds.map((id) => restoreTask.mutateAsync(id))),
      );
    } catch {
      toast.error("Gagal menghapus tugas");
    }
  }

  return (
    <Card
      compact
      onClick={(e) => {
        if (open) return;
        if ((e.target as HTMLElement).closest("button")) return;
        setOpen(true);
      }}
      className={cn(
        open ? undefined : "cursor-pointer py-1.5 hover:bg-sand/20",
        "transition-[padding,background-color] duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
      )}
    >
      <Collapsible open={open} onOpenChange={setOpen} title={`Inbox (${tasks.length})`}>
        {tasks.length === 0 ? (
          <p className="text-sm text-forest-muted">Belum ada tugas di Inbox.</p>
        ) : (
          <div className="flex flex-col">
            {visibleSelectedIds.length > 0 ? (
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] bg-sand/60 px-2 py-1 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-forest">
                    {visibleSelectedIds.length} dipilih
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedIds(allSelected ? new Set() : new Set(tasks.map((t) => t.id)))
                    }
                    className="text-forest-muted underline hover:text-forest"
                  >
                    {allSelected ? "Lepas semua" : "Pilih semua"}
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isBulkPending}
                    onClick={() => void handleMoveSelected()}
                    className="rounded-[var(--radius-control)] bg-sage-soft/70 px-2 py-0.5 font-medium text-forest hover:bg-sage-soft disabled:opacity-50"
                  >
                    → Hari Ini
                  </button>
                  <button
                    type="button"
                    disabled={isBulkPending}
                    onClick={() => void handleDeleteSelected()}
                    className="rounded-[var(--radius-control)] bg-danger-soft px-2 py-0.5 font-medium text-danger hover:bg-danger-soft/80 disabled:opacity-50"
                  >
                    Hapus
                  </button>
                  <button
                    type="button"
                    disabled={isBulkPending}
                    onClick={clearSelection}
                    className="px-1 text-forest-muted hover:text-forest disabled:opacity-50"
                  >
                    Batal
                  </button>
                </div>
              </div>
            ) : null}
            <div className="inbox-scroll flex max-h-[220px] flex-col overflow-y-scroll pr-1 sm:max-h-[160px]">
              {(expanded || visibleSelectedIds.length ? tasks : tasks.slice(0, 3)).map((task, i) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  variant="inbox"
                  today={today}
                  onEdit={onEdit}
                  onSelect={onSelect}
                  selected={selectedIds.has(task.id)}
                  onSelectedChange={(checked) => toggleSelect(task.id, checked)}
                  className={open ? "task-row-in" : undefined}
                  style={{ animationDelay: `${Math.min(i, 8) * 30}ms` }}
                />
              ))}
            </div>
            {tasks.length > 3 && !visibleSelectedIds.length && <button className="min-h-9 text-sm text-sage-strong" onClick={() => setExpanded(!expanded)}>{expanded ? "Ringkas" : `Lihat semua (${tasks.length})`}</button>}
          </div>
        )}
      </Collapsible>
    </Card>
  );
}
