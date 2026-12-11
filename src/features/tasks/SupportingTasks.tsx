import { Plus } from "lucide-react";
import { Collapsible } from "../../components/ui/Collapsible";
import { IconButton } from "../../components/ui/IconButton";
import { useUiStore } from "../../stores/uiStore";
import type { LocalDate, TaskWithProject } from "../../types/domain";
import { TaskRow } from "./TaskRow";

export interface SupportingTasksProps {
  tasks: (TaskWithProject & { isOverdue: boolean })[];
  today: LocalDate;
  onEdit: (task: TaskWithProject) => void;
}

export function SupportingTasks({ tasks, today, onEdit }: SupportingTasksProps) {
  const supportingOpen = useUiStore((s) => s.supportingOpen);
  const setSupportingOpen = useUiStore((s) => s.setSupportingOpen);
  const requestCaptureFocus = useUiStore((s) => s.requestCaptureFocus);
  const openCount = tasks.filter((t) => !t.isDone).length;

  return (
    <Collapsible
      id="supporting-tasks"
      open={supportingOpen}
      onOpenChange={setSupportingOpen}
      title={`Tugas Pendukung Hari Ini (${openCount} belum selesai)`}
      right={
        <IconButton
          aria-label="Tambah tugas pendukung"
          onClick={() => requestCaptureFocus("ctrl-k")}
        >
          <Plus size={18} aria-hidden />
        </IconButton>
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
