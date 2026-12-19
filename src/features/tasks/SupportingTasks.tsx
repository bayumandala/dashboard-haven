import { Plus } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { Collapsible } from "../../components/ui/Collapsible";
import { cn } from "../../lib/cn";
import { useUiStore } from "../../stores/uiStore";
import type { LocalDate, TaskWithProject } from "../../types/domain";
import { TaskRow } from "./TaskRow";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/Tooltip";

export interface SupportingTasksProps {
  tasks: (TaskWithProject & { isOverdue: boolean })[];
  today: LocalDate;
  onAdd: () => void;
  onEdit: (task: TaskWithProject) => void;
  onSelect?: (task: TaskWithProject) => void;
}

// FLIP tukar tempat: turun lewat belakang (scale+opacity menyusut di tengah jalan), naik di depan (scale membesar sesaat).
const FLIP_MS = 380;
const FLIP_EASING = "cubic-bezier(0.22, 1, 0.36, 1)"; // --ease-haven

export function SupportingTasks({ tasks, today, onAdd, onEdit, onSelect }: SupportingTasksProps) {
  const supportingOpen = useUiStore((s) => s.supportingOpen);
  const setSupportingOpen = useUiStore((s) => s.setSupportingOpen);
  const openCount = tasks.filter((t) => !t.isDone).length;
  const rowEls = useRef(new Map<string, HTMLDivElement>());
  const prevTops = useRef(new Map<string, number>());
  const flipAnims = useRef(new Map<string, Animation>());

  // offsetTop (bukan rect): rect ikut transform animasi masuk/FLIP sehingga delta rusak.
  useLayoutEffect(() => {
    const tops = new Map<string, number>();
    for (const [id, el] of rowEls.current) tops.set(id, el.offsetTop);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      for (const task of tasks) {
        const el = rowEls.current.get(task.id);
        const prev = prevTops.current.get(task.id);
        const next = tops.get(task.id);
        if (!el || prev === undefined || next === undefined) continue;
        const dy = prev - next;
        if (Math.abs(dy) < 12) continue; // sisa animasi masuk, bukan reorder (baris min 32px)
        flipAnims.current.get(task.id)?.cancel();
        const down = dy < 0;
        el.style.zIndex = down ? "0" : "2";
        const anim = el.animate(
          down
            ? [
                { transform: `translateY(${dy}px) scale(1)`, opacity: 1 },
                { transform: `translateY(${dy * 0.45}px) scale(0.96)`, opacity: 0.55, offset: 0.55 },
                { transform: "translateY(0) scale(1)", opacity: 1 },
              ]
            : [
                { transform: `translateY(${dy}px) scale(1.03)`, opacity: 1 },
                { transform: "translateY(0) scale(1)", opacity: 1 },
              ],
          { duration: FLIP_MS, easing: FLIP_EASING },
        );
        flipAnims.current.set(task.id, anim);
        anim.onfinish = () => {
          el.style.zIndex = "";
          flipAnims.current.delete(task.id);
        };
      }
    }
    prevTops.current = tops;
  });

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
          {tasks.map((task, i) => (
            <div
              key={task.id}
              ref={(el) => {
                if (el) rowEls.current.set(task.id, el);
                else rowEls.current.delete(task.id);
              }}
              className={cn("relative", supportingOpen && "task-row-in")}
              style={{ animationDelay: `${Math.min(i, 8) * 90}ms` }}
            >
              <TaskRow task={task} variant="supporting" today={today} onEdit={onEdit} onSelect={onSelect} />
            </div>
          ))}
        </div>
      )}
    </Collapsible>
  );
}
