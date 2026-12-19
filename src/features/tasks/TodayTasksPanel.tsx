import { useMemo, useState } from "react";
import type { ID, LocalDate, TaskWithProject } from "../../types/domain";
import { Card } from "../../components/ui/Card";
import { InboxTasks } from "./InboxTasks";
import { MitList } from "./MitList";
import { SupportingTasks } from "./SupportingTasks";
import { TaskDetailDialog } from "./TaskDetailDialog";
import { TaskDialog } from "./TaskDialog";
import { useTodayTasks } from "./useTasks";

export interface TodayTasksPanelProps {
  today: LocalDate;
}

export function TodayTasksPanel({ today }: TodayTasksPanelProps) {
  const { data, isPending, isError } = useTodayTasks(today);
  const [editingTask, setEditingTask] = useState<TaskWithProject | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [viewingTaskId, setViewingTaskId] = useState<ID | null>(null);

  const viewingTask = useMemo(() => {
    if (!viewingTaskId || !data) return null;
    return (
      data.mits.find((t) => t.id === viewingTaskId) ??
      data.supporting.find((t) => t.id === viewingTaskId) ??
      data.inbox.find((t) => t.id === viewingTaskId) ??
      null
    );
  }, [viewingTaskId, data]);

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

  if (isPending) {
    return <p className="text-sm text-forest-muted">Memuat tugas hari ini…</p>;
  }
  if (isError || !data) {
    return <p className="text-sm text-danger">Gagal memuat tugas hari ini.</p>;
  }

  const isCurrentMit = editingTask
    ? data.mits.some((t) => t.id === editingTask.id)
    : false;

  return (
    <div className="flex flex-col gap-4">
      <Card compact className="flex flex-col gap-2">
        <MitList tasks={data.mits} today={today} onEdit={openEdit} onSelect={openDetail} />
        <SupportingTasks
          tasks={data.supporting}
          today={today}
          onAdd={openCreate}
          onEdit={openEdit}
          onSelect={openDetail}
        />
      </Card>
      <InboxTasks tasks={data.inbox} today={today} onEdit={openEdit} onSelect={openDetail} />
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
        mitCount={data.mits.length}
        isCurrentMit={isCurrentMit}
      />
    </div>
  );
}
