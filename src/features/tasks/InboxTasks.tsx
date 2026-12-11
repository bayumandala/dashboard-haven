import { useState } from "react";
import { Collapsible } from "../../components/ui/Collapsible";
import type { LocalDate, TaskWithProject } from "../../types/domain";
import { TaskRow } from "./TaskRow";

export interface InboxTasksProps {
  tasks: TaskWithProject[];
  today: LocalDate;
  onEdit: (task: TaskWithProject) => void;
}

export function InboxTasks({ tasks, today, onEdit }: InboxTasksProps) {
  const [open, setOpen] = useState(false);

  if (tasks.length === 0) return null;

  return (
    <Collapsible open={open} onOpenChange={setOpen} title={`Inbox (${tasks.length})`}>
      <div className="flex flex-col">
        {tasks.map((task) => (
          <TaskRow key={task.id} task={task} variant="inbox" today={today} onEdit={onEdit} />
        ))}
      </div>
    </Collapsible>
  );
}
