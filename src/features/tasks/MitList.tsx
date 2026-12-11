import { SectionHeader } from "../../components/ui/SectionHeader";
import type { LocalDate, TaskWithProject } from "../../types/domain";
import { TaskRow } from "./TaskRow";

export interface MitListProps {
  tasks: TaskWithProject[];
  today: LocalDate;
  onEdit: (task: TaskWithProject) => void;
}

export function MitList({ tasks, today, onEdit }: MitListProps) {
  return (
    <section className="flex flex-col gap-2">
      <SectionHeader
        title="ZONA EKSEKUSI HARIAN — Top 3 MITs"
        right={<span className="text-xs text-forest-muted">{tasks.length}/3</span>}
      />
      <div className="flex flex-col gap-1">
        {[0, 1, 2].map((i) => {
          const task = tasks[i];
          if (task) {
            return (
              <TaskRow key={task.id} task={task} variant="mit" today={today} onEdit={onEdit} />
            );
          }
          return (
            <div
              key={i}
              className="flex h-12 items-center rounded-[var(--radius-control)] border border-dashed border-sand px-3 text-sm text-forest-muted"
            >
              Slot MIT kosong — angkat dari Pendukung/Inbox
            </div>
          );
        })}
      </div>
    </section>
  );
}
