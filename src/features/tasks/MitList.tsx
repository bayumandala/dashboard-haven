import { SectionHeader } from "../../components/ui/SectionHeader";
import type { LocalDate, TaskWithProject } from "../../types/domain";
import { TaskRow } from "./TaskRow";

export interface MitListProps {
  tasks: TaskWithProject[];
  today: LocalDate;
  onEdit: (task: TaskWithProject) => void;
  onSelect?: (task: TaskWithProject) => void;
}

export function MitList({ tasks, today, onEdit, onSelect }: MitListProps) {
  return (
    <section className="flex flex-col gap-2">
      <SectionHeader
        title="TOP 3 PRIORITAS"
        titleClassName="text-lg leading-none pl-1.5"
        right={
          <span className="inline-flex h-5 w-11 items-center justify-center text-xs text-forest-muted sm:w-8">
            {tasks.length}/3
          </span>
        }
      />
      <div className="flex flex-col gap-0 divide-y divide-sand">
        {[0, 1, 2].map((i) => {
          const task = tasks[i];
          if (task) {
            return (
              <TaskRow key={task.id} task={task} variant="mit" today={today} onEdit={onEdit} onSelect={onSelect} />
            );
          }
          return (
            <div
              key={i}
              className="flex h-9 items-center rounded-[var(--radius-control)] border border-dashed border-sand px-3 text-sm text-forest-muted"
            >
              Slot MIT kosong. Angkat dari Pendukung/Inbox
            </div>
          );
        })}
      </div>
    </section>
  );
}
