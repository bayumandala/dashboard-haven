import { useState, type KeyboardEvent } from "react";
import { Flame } from "lucide-react";
import { cn } from "../../lib/cn";
import type { HabitToday, LocalDate } from "../../types/domain";
import { useSetHabitMetric, useToggleHabit } from "./useHabits";

export interface HabitRowProps {
  habit: HabitToday;
  today: LocalDate;
  streak?: number;
}

export function HabitRow({ habit, today, streak = 0 }: HabitRowProps) {
  const toggle = useToggleHabit();
  const setMetric = useSetHabitMetric();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  const displayValue = habit.metricToday ?? habit.targetMetric;
  const hasMetric = displayValue !== null;
  const chipLabel = `(${displayValue}${habit.unit ? ` ${habit.unit}` : ""})`;

  function startEdit(): void {
    setDraft(habit.metricToday !== null ? String(habit.metricToday) : "");
    setEditing(true);
  }

  function save(): void {
    const trimmed = draft.trim();
    if (trimmed === "") {
      setMetric.mutate({ habitId: habit.id, date: today, value: null });
      setEditing(false);
      return;
    }
    const value = Number(trimmed);
    if (Number.isNaN(value)) {
      setEditing(false);
      return;
    }
    setMetric.mutate({ habitId: habit.id, date: today, value });
    setEditing(false);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>): void {
    if (e.key === "Enter") {
      e.preventDefault();
      save();
    } else if (e.key === "Escape") {
      e.preventDefault();
      setEditing(false);
    }
  }

  const isFire = streak > 7;
  const isGold = streak >= 3 && streak <= 7;

  return (
    <div
      className={cn(
        "flex min-h-8 items-center gap-2 rounded-[var(--radius-control)] px-2 py-1 transition-colors",
        habit.completedToday
          ? "bg-sage-soft/50 text-forest"
          : "hover:bg-sand/50",
      )}
    >
      <button
        type="button"
        aria-pressed={habit.completedToday}
        data-checked={habit.completedToday}
        aria-label={`Tandai selesai: ${habit.name}`}
        disabled={toggle.isPending || setMetric.isPending}
        onClick={() =>
          toggle.mutate({ habitId: habit.id, date: today, completed: !habit.completedToday })
        }
        className="flex min-w-0 flex-1 items-center gap-2 text-left disabled:opacity-50"
      >
        <span
          title={habit.name}
          className={cn(
            "min-w-0 truncate text-sm",
            habit.completedToday ? "font-medium text-forest" : "text-forest",
          )}
        >
          {habit.name}
        </span>
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          className={cn(
            "size-[14px] shrink-0 transition-colors",
            habit.completedToday
              ? "text-[var(--color-sage-strong)]"
              : "text-forest-muted/40",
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
      {editing ? (
        <input
          type="number"
          step="0.1"
          min="0"
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          aria-label={`Metrik ${habit.name}`}
          className="h-8 w-16 shrink-0 rounded-[var(--radius-control)] border border-[var(--color-control-border)] bg-cream px-2 text-sm text-forest"
        />
      ) : hasMetric ? (
        <button
          type="button"
          onClick={startEdit}
          disabled={setMetric.isPending}
          aria-label={`Ubah metrik ${habit.name}: ${chipLabel}`}
          className="inline-flex h-7 shrink-0 items-center rounded-full bg-sand/70 px-2 text-xs text-forest hover:bg-sand disabled:opacity-50"
        >
          {chipLabel}
        </button>
      ) : null}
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
