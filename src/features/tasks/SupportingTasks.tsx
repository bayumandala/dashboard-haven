import { Plus } from "lucide-react";
import { Collapsible } from "../../components/ui/Collapsible";
import { useUiStore } from "../../stores/uiStore";
import type { LocalDate, TaskWithProject } from "../../types/domain";
import { TaskRow } from "./TaskRow";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/Tooltip";

export interface SupportingTasksProps {
  tasks: (TaskWithProject & { isOverdue: boolean })[];
  today: LocalDate;
  onAdd: () => void;
  onEdit: (task: TaskWithProject) => void;
}

export function SupportingTasks({ tasks, today, onAdd, onEdit }: SupportingTasksProps) {
  const supportingOpen = useUiStore((s) => s.supportingOpen);
  const setSupportingOpen = useUiStore((s) => s.setSupportingOpen);
  const openCount = tasks.filter((t) => !t.isDone).length;

  return (
    <Collapsible
      id="supporting-tasks"
      className="border-t border-sand pt-2"
      open={supportingOpen}
      onOpenChange={setSupportingOpen}
      title={`Tugas Pendukung Hari Ini (${openCount} belum selesai)`}
      right={
        <span className="inline-flex w-11 shrink-0 items-center justify-center sm:w-8">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onAdd}
                aria-label="Tambah tugas pendukung"
                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sage-soft/70 text-forest transition-colors hover:bg-sage-soft"
              >
                <Plus size={11} aria-hidden />
              </button>
            </TooltipTrigger>
            <TooltipContent>Tambah tugas pendukung</TooltipContent>
          </Tooltip>
        </span>
      }
    >
      {tasks.length === 0 ? (
        <p className="text-sm text-forest-muted">Belum ada tugas pendukung hari ini.</p>
      ) : (
        <div className="flex flex-col">
          {tasks.map((task) => (
            <TaskRow key={task.id} task={task} variant="supporting" today={today} onEdit={onEdit} />
          ))}
        </div>
      )}
    </Collapsible>
  );
}
