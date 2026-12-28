import { PanelSkeleton } from "../../components/ui/PanelSkeleton";
import { useMemo, useState } from "react";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { cn } from "../../lib/cn";
import { useToday } from "../../hooks/useToday";
import { isScheduledOnDate, routineBlock, sortByRoutine } from "../../lib/habitMath";
import type { HabitSubtask, LocalDate } from "../../types/domain";
import { HabitQuickLogDialog } from "./HabitQuickLogDialog";
import { HabitRow } from "./HabitRow";
import { HabitWizardDialog } from "./HabitWizardDialog";
import {
  useHabitConsistency,
  useHabitStreaks,
  useHabitSubtasks,
  useHabitsToday,
  useSubtaskLogsForDate,
} from "./useHabits";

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
  const { data: allSubtasks = [] } = useHabitSubtasks();
  const { data: subtaskLogs = [] } = useSubtaskLogsForDate(today);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [quickLogHabitId, setQuickLogHabitId] = useState<string | null>(null);

  const subtasksByHabit = useMemo(() => {
    const map = new Map<string, HabitSubtask[]>();
    for (const s of allSubtasks) {
      const list = map.get(s.habitId) ?? [];
      list.push(s);
      map.set(s.habitId, list);
    }
    return map;
  }, [allSubtasks]);

  const completedSubtaskIds = useMemo(
    () => new Set(subtaskLogs.filter((l) => l.completed).map((l) => l.subtaskId)),
    [subtaskLogs],
  );

  const scheduled = useMemo(
    () => (habits ?? []).filter((h) => isScheduledOnDate(h, today)),
    [habits, today],
  );
  const completed = scheduled.filter((h) => h.statusToday === "done" || h.completedToday).length;
  const current = routineBlock(new Date());
  const sorted = useMemo(() => sortByRoutine(scheduled, current), [scheduled, current]);

  const quickLogHabit = useMemo(
    () => (quickLogHabitId ? sorted.find((h) => h.id === quickLogHabitId) ?? null : null),
    [sorted, quickLogHabitId],
  );

  return (
    <Card
      compact
      className={cn(
        "flex max-h-[calc(50%-0.5rem)] min-h-32 flex-initial flex-col",
        shrunk && "lg:max-h-none lg:flex-1",
      )}
    >
      <div className="mb-3 flex shrink-0 items-center gap-2">
        <h2 className="flex-1 font-display text-sm font-semibold text-forest">Kebiasaan hari ini</h2>
        {!!scheduled.length && (
          <span className="text-xs tabular-nums" aria-live="polite">
            {completed}/{scheduled.length}
          </span>
        )}
        <span title="Konsistensi 30 hari vs target mingguan">
          <Badge variant="category">
            {consistency !== null && consistency !== undefined ? `${consistency}%` : "-"}
          </Badge>
        </span>
      </div>

      {habitsError ? (
        <p className="text-sm text-danger">Gagal memuat daftar habit.</p>
      ) : habits === undefined ? (
        <PanelSkeleton shape="list" label="Memuat kebiasaan…" />
      ) : sorted.length === 0 ? (
        <div className="flex flex-col items-start gap-2">
          <p className="text-sm text-forest-muted">Belum ada habit terjadwal hari ini</p>
          <Button type="button" variant="soft" onClick={() => setWizardOpen(true)}>
            Tambah habit
          </Button>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto lg:-mr-3 lg:pr-1 lg:[scrollbar-gutter:stable]">
          {completed === sorted.length && (
            <p className="text-xs font-semibold text-sage-strong">
              Semua kebiasaan hari ini selesai.
            </p>
          )}
          {sorted.map((habit) => {
            const subs = subtasksByHabit.get(habit.id) ?? [];
            const subProgress =
              habit.evaluationType === "checklist"
                ? {
                    done: subs.filter((s) => completedSubtaskIds.has(s.id)).length,
                    total: subs.length,
                  }
                : undefined;
            return (
              <HabitRow
                key={habit.id}
                habit={habit}
                today={today}
                streak={streaks?.[habit.id] ?? 0}
                subtaskProgress={subProgress}
                onOpenQuickLog={(h) => setQuickLogHabitId(h.id)}
              />
            );
          })}
        </div>
      )}

      <HabitWizardDialog open={wizardOpen} onOpenChange={setWizardOpen} />

      <HabitQuickLogDialog
        habit={quickLogHabit}
        date={today}
        subtasks={quickLogHabit ? subtasksByHabit.get(quickLogHabit.id) ?? [] : []}
        completedSubtaskIds={completedSubtaskIds}
        onClose={() => setQuickLogHabitId(null)}
      />
    </Card>
  );
}
