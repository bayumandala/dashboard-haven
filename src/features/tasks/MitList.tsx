import { SectionHeader } from "../../components/ui/SectionHeader";
import type { LocalDate, TaskWithProject } from "../../types/domain";
import { TaskRow } from "./TaskRow";

export interface MitListProps {
  onAdd?: () => void;
  tasks: TaskWithProject[];
  today: LocalDate;
  onEdit: (task: TaskWithProject) => void;
  onSelect?: (task: TaskWithProject) => void;
}

export function MitList({ onAdd, tasks, today, onEdit, onSelect }: MitListProps) {
  const done = tasks.filter(t => t.isDone).length;
  return (
    <section className="flex flex-col gap-2">
      <SectionHeader
        title="Prioritas hari ini"
        titleClassName="text-md leading-snug"
        right={
          <span className="inline-flex h-5 w-11 items-center justify-center text-xs text-forest-muted sm:w-8">
            {done}/{tasks.length || 3}
          </span>
        }
      />
      <div className="haven-progress" role="progressbar" aria-label="Prioritas selesai" aria-valuenow={done} aria-valuemax={tasks.length || 3}>
        <div style={{width: (100 * done / (tasks.length || 3)) + "%"}}/>
      </div>
      <div className="divide-y divide-sand">
        {tasks.map(task => <TaskRow key={task.id} task={task} variant="mit" today={today} onEdit={onEdit} onSelect={onSelect} />)}
      </div>
      {tasks.length < 3 && onAdd && <button className="min-h-9 rounded-xl px-2 text-left text-sm text-forest-muted hover:bg-sage-mist" onClick={onAdd}>
        + Tambahkan prioritas · {3 - tasks.length} slot tersisa
      </button>}
    </section>
  );
}
