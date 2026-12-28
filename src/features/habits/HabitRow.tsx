import { CheckSquare, Clock, Flame } from "lucide-react";
import { cn } from "../../lib/cn";
import type { HabitToday, LocalDate } from "../../types/domain";
import { useToggleHabit } from "./useHabits";

export interface HabitRowProps {
  habit: HabitToday;
  today: LocalDate;
  streak?: number;
  subtaskProgress?: { done: number; total: number };
  onOpenQuickLog?: (habit: HabitToday) => void;
}

export function HabitRow({
  habit,
  today,
  streak = 0,
  subtaskProgress,
  onOpenQuickLog,
}: HabitRowProps) {
  const toggle = useToggleHabit();

  const isChecklist = habit.evaluationType === "checklist";
  const isTimer = habit.evaluationType === "timer";
  const isNumeric =
    habit.evaluationType === "numeric" ||
    (habit.evaluationType === "boolean" && habit.targetMetric !== null);
  const needsPopup = isChecklist || isTimer || isNumeric;

  const isDone = habit.statusToday === "done" || habit.completedToday;
  const isSkipped = habit.statusToday === "skipped";

  let chipLabel: string | null = null;
  if (isChecklist && subtaskProgress) {
    chipLabel = `${subtaskProgress.done}/${subtaskProgress.total}`;
  } else if (isTimer) {
    const val = habit.metricToday ?? 0;
    chipLabel = habit.targetMetric != null ? `${val}/${habit.targetMetric}m` : `${val}m`;
  } else if (isNumeric) {
    const val = habit.metricToday ?? 0;
    const unit = habit.unit ? ` ${habit.unit}` : "";
    chipLabel =
      habit.targetMetric != null ? `${val}/${habit.targetMetric}${unit}` : `${val}${unit}`;
  }

  function handlePrimaryClick(): void {
    if (needsPopup && onOpenQuickLog) {
      onOpenQuickLog(habit);
      return;
    }
    toggle.mutate({ habitId: habit.id, date: today, completed: !isDone });
  }

  const isFire = streak > 7;
  const isGold = streak >= 3 && streak <= 7;

  return (
    <div
      className={cn(
        "flex min-h-8 items-center gap-2 rounded-[var(--radius-control)] px-2 py-1 transition-colors",
        isDone
          ? "bg-sage-soft/50 text-forest"
          : isSkipped
            ? "bg-sand/40 text-forest-muted"
            : "hover:bg-sand/50",
      )}
    >
      <button
        type="button"
        aria-pressed={isDone}
        data-checked={isDone}
        aria-label={
          needsPopup ? `Catat progres: ${habit.name}` : `Tandai selesai: ${habit.name}`
        }
        disabled={toggle.isPending}
        onClick={handlePrimaryClick}
        className="flex min-w-0 flex-1 items-center gap-2 text-left disabled:opacity-50"
      >
        <span
          title={habit.name}
          className={cn(
            "min-w-0 truncate text-sm",
            isSkipped ? "line-through text-forest-muted" : isDone ? "font-medium text-forest" : "text-forest",
          )}
        >
          {habit.name}
        </span>
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          className={cn(
            "size-[14px] shrink-0 transition-colors",
            isDone ? "text-[var(--color-sage-strong)]" : "text-forest-muted/40",
          )}
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path className="task-check-path" d="M20 6 9 17l-5-5" />
        </svg>
      </button>

      {chipLabel && (
        <button
          type="button"
          onClick={() => onOpenQuickLog?.(habit)}
          aria-label={`Isi progres ${habit.name}: ${chipLabel}`}
          className={cn(
            "inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2 text-xs font-medium tabular-nums transition-colors",
            isDone
              ? "bg-sage/60 text-forest hover:bg-sage"
              : "bg-sand/75 text-forest hover:bg-sand",
          )}
        >
          {isChecklist && <CheckSquare size={11} aria-hidden />}
          {isTimer && <Clock size={11} aria-hidden />}
          <span>{chipLabel}</span>
        </button>
      )}

      {/* lg:-mr-3 meniadakan px-2 baris + pr-1 list agar pill streak rata kanan di bawah badge persen header. */}
      <span
        title={`Streak ${streak} hari`}
        className={cn(
          "inline-flex shrink-0 items-center justify-end gap-1 rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums lg:-mr-3",
          isFire
            ? "border border-orange-400/80 bg-orange-100 text-orange-700 shadow-[0_0_8px_rgba(249,115,22,0.4)]"
            : isGold
              ? "border border-amber-400/70 bg-amber-100/90 text-amber-800"
              : "text-forest-muted",
        )}
      >
        {streak}h
        <Flame
          size={12}
          aria-hidden
          className={cn(
            "shrink-0",
            isFire
              ? "fill-orange-500 text-orange-600 drop-shadow-[0_0_4px_rgba(249,115,22,0.6)]"
              : isGold
                ? "fill-amber-400 text-amber-600"
                : "text-forest-muted/70",
          )}
        />
      </span>
    </div>
  );
}
