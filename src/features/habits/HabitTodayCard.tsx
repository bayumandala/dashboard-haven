import { useState } from "react";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { cn } from "../../lib/cn";
import { useToday } from "../../hooks/useToday";
import { routineBlock, sortByRoutine } from "../../lib/habitMath";
import type { LocalDate } from "../../types/domain";
import { HabitManagerDialog } from "./HabitManagerDialog";
import { HabitRow } from "./HabitRow";
import { useHabitConsistency, useHabitsToday, useHabitStreaks } from "./useHabits";

export interface HabitTodayCardProps {
  today?: LocalDate;
  /** True saat catatan sedang diedit: di lg kartu ini ikut flex-1 agar tingginya 1:1 dengan kartu catatan. */
  shrunk?: boolean;
}

export function HabitTodayCard({ today: todayProp, shrunk = false }: HabitTodayCardProps) {
  const hookToday = useToday();
  const today = todayProp ?? hookToday;
  const { data: habits, isError: habitsError } = useHabitsToday(today);
  const { data: consistency } = useHabitConsistency(today);
  const { data: streaks } = useHabitStreaks(today);
  const [managerOpen, setManagerOpen] = useState(false);

  const current = routineBlock(new Date());
  const sorted = habits ? sortByRoutine(habits, current) : [];

  return (
    <Card
      compact
      className={cn(
        "flex max-h-[calc(50%-0.5rem)] min-h-32 flex-initial flex-col",
        shrunk && "lg:max-h-none lg:flex-1",
      )}
    >
      <div className="mb-3 flex shrink-0 items-center gap-2">
        <h2 className="flex-1 font-display text-sm font-semibold text-forest">Habit Hari Ini</h2>
        <span title="Konsistensi 30 hari vs target mingguan">
          <Badge variant="category">
            {consistency !== null && consistency !== undefined ? `${consistency}%` : "-"}
          </Badge>
        </span>
      </div>

      {habitsError ? (
        <p className="text-sm text-danger">Gagal memuat daftar habit.</p>
      ) : habits === undefined ? (
        <p className="text-sm text-forest-muted">Memuat habit…</p>
      ) : habits.length === 0 ? (
        <div className="flex flex-col items-start gap-2">
          <p className="text-sm text-forest-muted">Belum ada habit</p>
          <Button type="button" variant="soft" onClick={() => setManagerOpen(true)}>
            Tambah habit
          </Button>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto lg:-mr-3 lg:pr-1 lg:[scrollbar-gutter:stable]">
          {sorted.map((habit) => (
            <HabitRow key={habit.id} habit={habit} today={today} streak={streaks?.[habit.id] ?? 0} />
          ))}
        </div>
      )}

      <HabitManagerDialog open={managerOpen} onOpenChange={setManagerOpen} />
    </Card>
  );
}
