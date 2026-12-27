import { PanelSkeleton } from "../../components/ui/PanelSkeleton";
import { Fragment, useMemo, useState, type CSSProperties } from "react";
import { ChevronLeft, ChevronRight, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { IconButton } from "../../components/ui/IconButton";
import { SectionHeader } from "../../components/ui/SectionHeader";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/Tooltip";
import { TrashDialog } from "../../components/ui/TrashDialog";
import { useToday } from "../../hooks/useToday";
import { addDays, parseLocalDate, toLocalDate } from "../../lib/dates";
import { cn } from "../../lib/cn";
import type { LocalDate, RoutineTime } from "../../types/domain";
import { HabitManagerDialog } from "./HabitManagerDialog";
import { SkillLogsPanel } from "./SkillLogsPanel";
import {
  useDeletedSkillLogs,
  useHabitMatrix,
  usePermanentDeleteSkillLog,
  useRestoreSkillLog,
  useToggleHabit,
} from "./useHabits";

const DAY_LABELS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"] as const;
const ROUTINES: readonly RoutineTime[] = ["Pagi", "Siang", "Malam"];

function mondayOfWeek(ld: LocalDate): LocalDate {
  const d = parseLocalDate(ld);
  const offset = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - offset);
  return toLocalDate(d);
}

export function HabitsPage() {
  const today = useToday();
  const [weekStart, setWeekStart] = useState<LocalDate>(() => mondayOfWeek(today));
  const [managerOpen, setManagerOpen] = useState(false);
  const toggle = useToggleHabit();

  const weekEnd = useMemo(() => addDays(weekStart, 6), [weekStart]);
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart],
  );

  const { data: deletedSkillLogs = [] } = useDeletedSkillLogs();
  const restoreSkillLog = useRestoreSkillLog();
  const permanentDeleteSkillLog = usePermanentDeleteSkillLog();

  const { data, isPending, isError } = useHabitMatrix(weekStart, weekEnd);
  const habits = data?.habits ?? [];
  const logs = data?.logs ?? [];

  const completedSet = useMemo(
    () =>
      new Set(
        logs.filter((log) => log.completed).map((log) => `${log.habitId}:${log.logDate}`),
      ),
    [logs],
  );

  function shiftWeek(delta: number): void {
    setWeekStart((prev) => addDays(prev, delta));
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-xl font-bold text-forest">Kebiasaan</h1>
        <Button variant="primary" onClick={() => setManagerOpen(true)}>
          <SlidersHorizontal size={14} aria-hidden />
          Kelola Habit
        </Button>
      </div>

      <Card compact className="flex flex-wrap items-center gap-2" aria-label="Navigasi minggu">
        <div className="flex items-center gap-1">
          <Tooltip>
            <TooltipTrigger asChild>
              <IconButton aria-label="Minggu lalu" onClick={() => shiftWeek(-7)}>
                <ChevronLeft size={16} aria-hidden />
              </IconButton>
            </TooltipTrigger>
            <TooltipContent side="bottom">Minggu lalu</TooltipContent>
          </Tooltip>
          <Button
            type="button"
            variant="soft"
            onClick={() => setWeekStart(mondayOfWeek(today))}
          >
            Minggu Ini
          </Button>
          <Tooltip>
            <TooltipTrigger asChild>
              <IconButton aria-label="Minggu depan" onClick={() => shiftWeek(7)}>
                <ChevronRight size={16} aria-hidden />
              </IconButton>
            </TooltipTrigger>
            <TooltipContent side="bottom">Minggu depan</TooltipContent>
          </Tooltip>
        </div>
        <span className="px-1 text-sm font-medium tabular-nums text-forest-muted">
          {weekStart} – {weekEnd}
        </span>
      </Card>

      <Card compact className="flex flex-col gap-3">
        <SectionHeader
          title="Kebiasaan minggu ini"
          right={<Badge variant="category">{habits.length} habit</Badge>}
        />
        {isPending ? (
          <PanelSkeleton shape="calendar" label="Memuat kebiasaan…"/>
        ) : isError ? (
          <p className="text-sm text-danger">Gagal memuat habit.</p>
        ) : habits.length === 0 ? (
          <EmptyState
            compact
            title="Belum ada habit aktif"
            description="Tambahkan habit harian untuk mulai memantau konsistensi mingguan."
            action={
              <Button type="button" variant="soft" onClick={() => setManagerOpen(true)}>
                Tambah habit
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-sand text-left">
                  <th className="px-2 py-2 font-medium text-forest">Habit</th>
                  {days.map((date, i) => (
                    <th key={date} className="px-2 py-2 text-center font-medium text-forest">
                      <span className={cn(date === today && "font-semibold underline")}>
                        {DAY_LABELS[i]}
                      </span>
                      <span className="block text-xs font-normal text-forest-muted">
                        {date.slice(8)}
                      </span>
                    </th>
                  ))}
                  <th className="px-2 py-2 text-center font-medium text-forest">Capaian</th>
                  <th className="px-2 py-2 font-medium text-forest">Progres</th>
                </tr>
              </thead>
              <tbody>
                {ROUTINES.map((routine) => {
                  const group = habits
                    .filter((habit) => habit.routineTime === routine)
                    .sort((a, b) => a.sortOrder - b.sortOrder);
                  if (group.length === 0) return null;
                  return (
                    <Fragment key={routine}>
                      <tr className="border-b border-sand">
                        <th
                          colSpan={10}
                          className="bg-sand/40 px-2 py-1 text-left text-xs font-semibold text-forest"
                        >
                          {routine}
                        </th>
                      </tr>
                      {group.map((habit, hi) => {
                        const doneCount = days.filter((date) =>
                          completedSet.has(`${habit.id}:${date}`),
                        ).length;
                        const pct =
                          habit.targetPerWeek > 0
                            ? Math.min(100, Math.round((doneCount / habit.targetPerWeek) * 100))
                            : 0;
                        return (
                          <tr
                            key={habit.id}
                            style={{ animationDelay: `${Math.min(hi, 8) * 40}ms` }}
                            className="task-row-in border-b border-sand/60 transition-colors hover:bg-sand/25"
                          >
                            <td className="max-w-40 px-2 py-1.5">
                              <span className="block truncate text-forest" title={habit.name}>
                                {habit.name}
                              </span>
                            </td>
                            {days.map((date, i) => {
                              const done = completedSet.has(`${habit.id}:${date}`);
                              return (
                                <td key={date} className="px-2 py-1.5 text-center">
                                  <button
                                    type="button"
                                    aria-pressed={done}
                                    data-checked={done}
                                    data-completed={done}
                                    aria-label={`${habit.name} ${DAY_LABELS[i]} ${date}`}
                                    disabled={toggle.isPending}
                                    onClick={() =>
                                      toggle.mutate({
                                        habitId: habit.id,
                                        date,
                                        completed: !done,
                                      })
                                    }
                                    className={cn(
                                      "pressable inline-flex size-8 items-center justify-center rounded-[var(--radius-control)] border text-sm transition-colors disabled:opacity-50",
                                      done
                                        ? "border-[var(--color-sage-strong)] bg-sage text-forest"
                                        : "border-[var(--color-control-border)] bg-cream text-forest-muted hover:bg-sand/60",
                                    )}
                                  >
                                    {done ? "✓" : ""}
                                  </button>
                                </td>
                              );
                            })}
                            <td className="px-2 py-1.5 text-center tabular-nums text-forest">
                              {doneCount}/{habit.targetPerWeek}
                            </td>
                            <td className="min-w-24 px-2 py-1.5">
                              <div
                                className="h-2 w-full overflow-hidden rounded-full bg-sand"
                                role="progressbar"
                                aria-label={`Progres ${habit.name}`}
                                aria-valuenow={pct}
                                aria-valuemin={0}
                                aria-valuemax={100}
                              >
                                <div
                                  className="progress-fill h-full w-full rounded-full bg-sage-strong"
                                  style={
                                    {
                                      transform: `scaleX(${pct / 100})`,
                                      "--progress": pct / 100,
                                    } as CSSProperties
                                  }
                                />
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <SkillLogsPanel />

      <HabitManagerDialog open={managerOpen} onOpenChange={setManagerOpen} />

      <div className="flex justify-end pt-2">
        <TrashDialog
          label="Sampah Log Keterampilan"
          description="Pulihkan log keterampilan yang terhapus atau hapus secara permanen."
          items={deletedSkillLogs.map((log) => ({
            id: log.id,
            title: log.topic,
            meta: `${log.logDate} · ${log.durationMinutes} menit`,
            deletedAt: log.deletedAt,
          }))}
          onRestore={(id) =>
            restoreSkillLog.mutate(id, {
              onSuccess: () => toast.success("Log keterampilan dipulihkan"),
              onError: () => toast.error("Gagal memulihkan log keterampilan"),
            })
          }
          onPermanentDelete={(id) =>
            permanentDeleteSkillLog.mutate(id, {
              onSuccess: () => toast.success("Log keterampilan dihapus permanen"),
              onError: () => toast.error("Gagal menghapus log keterampilan secara permanen"),
            })
          }
          busy={restoreSkillLog.isPending || permanentDeleteSkillLog.isPending}
        />
      </div>
    </div>
  );
}

export default HabitsPage;
