import { useState, type KeyboardEvent } from "react";
import { RoundCheckbox } from "../../components/ui/RoundCheckbox";
import { cn } from "../../lib/cn";
import type { HabitToday, LocalDate } from "../../types/domain";
import { useSetHabitMetric, useToggleHabit } from "./useHabits";

export interface HabitRowProps {
  habit: HabitToday;
  today: LocalDate;
}

export function HabitRow({ habit, today }: HabitRowProps) {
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

  return (
    <div className="flex min-h-8 items-center gap-2 py-1">
      <RoundCheckbox
        checked={habit.completedToday}
        disabled={toggle.isPending || setMetric.isPending}
        aria-label={`Tandai selesai: ${habit.name}`}
        onCheckedChange={(completed) =>
          toggle.mutate({ habitId: habit.id, date: today, completed })
        }
      />
      <span
        title={habit.name}
        className={cn(
          "min-w-0 flex-1 truncate text-sm text-forest",
          habit.completedToday && "text-forest-muted line-through",
        )}
      >
        {habit.name}
      </span>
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
          className="h-8 w-24 shrink-0 rounded-[var(--radius-control)] border border-sand bg-cream px-2 text-sm text-forest"
        />
      ) : hasMetric ? (
        <button
          type="button"
          onClick={startEdit}
          disabled={setMetric.isPending}
          aria-label={`Ubah metrik ${habit.name}: ${chipLabel}`}
          className="inline-flex h-8 shrink-0 items-center rounded-full bg-sand/70 px-2 text-xs text-forest hover:bg-sand disabled:opacity-50"
        >
          {chipLabel}
        </button>
      ) : null}
    </div>
  );
}
