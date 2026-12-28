import { useMemo, useState } from "react";
import {
  Archive,
  BarChart3,
  CalendarDays,
  Check,
  FastForward,
  Flag,
  Flame,
  Pencil,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { IconButton } from "../../components/ui/IconButton";
import { PanelSkeleton } from "../../components/ui/PanelSkeleton";
import { toastWithUndo } from "../../components/ui/createdToast";
import { cn } from "../../lib/cn";
import { addDays } from "../../lib/dates";
import {
  computeHabitStats,
  formatFrequencyLabel,
  isScheduledOnDate,
  isoWeekday,
} from "../../lib/habitMath";
import type { Habit, LocalDate } from "../../types/domain";
import { getHabitIcon, HABIT_COLOR_STYLES } from "./habitMeta";
import {
  useAllHabits,
  useArchiveHabit,
  useHabitLogsRange,
  useRestoreHabit,
  useToggleHabit,
} from "./useHabits";

const SHORT_DAY_BY_ISO = ["", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"] as const;

export interface HabitCardsViewProps {
  today: LocalDate;
  search: string;
  categoryFilter: string;
  onOpenDetail: (habit: Habit, tab?: "calendar" | "stats" | "edit") => void;
  onOpenWizard: () => void;
}

export function HabitCardsView({
  today,
  search,
  categoryFilter,
  onOpenDetail,
  onOpenWizard,
}: HabitCardsViewProps) {
  const [showArchived, setShowArchived] = useState(false);
  const { data: allHabits, isPending, isError } = useAllHabits();
  const from30 = useMemo(() => addDays(today, -29), [today]);
  const { data: logs = [] } = useHabitLogsRange(from30, today);
  const toggle = useToggleHabit();
  const archive = useArchiveHabit();
  const restore = useRestoreHabit();

  const last7Days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)),
    [today],
  );

  const logsByHabit = useMemo(() => {
    const map = new Map<string, typeof logs>();
    for (const l of logs) {
      const arr = map.get(l.habitId) ?? [];
      arr.push(l);
      map.set(l.habitId, arr);
    }
    return map;
  }, [logs]);

  const { active, archived } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (allHabits ?? []).filter((h) => {
      if (categoryFilter !== "Semua" && h.category !== categoryFilter) return false;
      if (q && !h.name.toLowerCase().includes(q) && !h.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    return {
      active: list.filter((h) => h.isActive),
      archived: list.filter((h) => !h.isActive),
    };
  }, [allHabits, search, categoryFilter]);

  if (isPending) {
    return (
      <Card compact>
        <PanelSkeleton shape="list" label="Memuat daftar habit…" />
      </Card>
    );
  }

  if (isError) {
    return (
      <Card compact>
        <p className="text-sm text-danger">Gagal memuat daftar habit.</p>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {active.length === 0 ? (
        <Card compact>
          <EmptyState
            compact
            title="Belum ada habit aktif"
            description="Buat habit baru untuk memantau progres 7 hari terakhir dan streak harian."
            action={
              <Button type="button" variant="soft" onClick={onOpenWizard}>
                + Buat Habit Baru
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {active.map((habit) => {
            const habitLogs = logsByHabit.get(habit.id) ?? [];
            const logMap = new Map(habitLogs.map((l) => [l.logDate, l]));
            const stats = computeHabitStats(habit, habitLogs, today);
            const colorStyle = HABIT_COLOR_STYLES[habit.color] ?? HABIT_COLOR_STYLES.sage;
            const Icon = getHabitIcon(habit.icon);

            return (
              <Card key={habit.id} compact className="flex flex-col gap-3">
                {/* Header ala item_habit.xml */}
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenDetail(habit, "calendar")}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <span
                      className={cn(
                        "flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-control)] border",
                        colorStyle.badge,
                      )}
                    >
                      <Icon size={16} aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-semibold text-forest">{habit.name}</span>
                        {habit.priority > 1 && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1 py-0.5 text-[10px] font-semibold text-amber-900">
                            <Flag size={10} aria-hidden />
                            P{habit.priority}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-forest-muted">
                        <span>{formatFrequencyLabel(habit)}</span>
                        <span>·</span>
                        <span>{habit.routineTime}</span>
                        <span>·</span>
                        <span>{habit.category}</span>
                      </div>
                    </div>
                  </button>
                </div>

                {/* Strip 7 hari terakhir ala item_habit_seven.xml */}
                <div className="grid grid-cols-7 gap-1">
                  {last7Days.map((date) => {
                    const log = logMap.get(date);
                    const scheduled = isScheduledOnDate(habit, date);
                    const isDone = log?.status === "done" || log?.completed === true;
                    const isSkipped = log?.status === "skipped";
                    const dayShort = SHORT_DAY_BY_ISO[isoWeekday(date)];
                    return (
                      <button
                        key={date}
                        type="button"
                        disabled={toggle.isPending}
                        onClick={() =>
                          toggle.mutate({ habitId: habit.id, date, completed: !isDone })
                        }
                        aria-label={`${habit.name} ${date}`}
                        className={cn(
                          "flex flex-col items-center rounded-[var(--radius-control)] border py-1 text-[11px] transition-colors",
                          isDone
                            ? colorStyle.active
                            : isSkipped
                              ? "border-amber-300 bg-amber-50 text-amber-800"
                              : scheduled
                                ? "border-sand bg-cream text-forest-muted hover:bg-sand/50"
                                : "border-dashed border-sand/70 bg-transparent text-forest-muted/50",
                        )}
                      >
                        <span className="text-[10px]">{dayShort}</span>
                        <span className="mt-0.5 flex h-4 items-center justify-center font-semibold tabular-nums">
                          {isDone ? (
                            <Check size={12} aria-hidden />
                          ) : isSkipped ? (
                            <FastForward size={11} aria-hidden />
                          ) : (
                            date.slice(8)
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Footer ala item_habit.xml: streak + % + quick actions */}
                <div className="flex items-center justify-between border-t border-sand/70 pt-2">
                  <div className="flex items-center gap-3 text-xs font-semibold tabular-nums text-forest">
                    <span className="inline-flex items-center gap-1" title="Streak aktif">
                      <Flame
                        size={13}
                        className={cn(
                          stats.currentStreak > 0 ? "text-amber-600" : "text-forest-muted/60",
                        )}
                        aria-hidden
                      />
                      {stats.currentStreak}h
                    </span>
                    <span title="Capaian 30 hari terakhir">
                      <Badge variant="category">{stats.rate30}%</Badge>
                    </span>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <IconButton
                      aria-label={`Kalender ${habit.name}`}
                      title="Kalender"
                      onClick={() => onOpenDetail(habit, "calendar")}
                    >
                      <CalendarDays size={15} aria-hidden />
                    </IconButton>
                    <IconButton
                      aria-label={`Statistik ${habit.name}`}
                      title="Statistik"
                      onClick={() => onOpenDetail(habit, "stats")}
                    >
                      <BarChart3 size={15} aria-hidden />
                    </IconButton>
                    <IconButton
                      aria-label={`Ubah ${habit.name}`}
                      title="Edit"
                      onClick={() => onOpenDetail(habit, "edit")}
                    >
                      <Pencil size={15} aria-hidden />
                    </IconButton>
                    <IconButton
                      aria-label={`Arsipkan ${habit.name}`}
                      title="Arsipkan"
                      disabled={archive.isPending}
                      onClick={() =>
                        archive.mutate(habit.id, {
                          onSuccess: () =>
                            toastWithUndo("Habit diarsipkan", habit.name, () =>
                              restore.mutateAsync(habit.id),
                            ),
                          onError: () => toast.error("Gagal mengarsipkan habit"),
                        })
                      }
                    >
                      <Archive size={15} aria-hidden />
                    </IconButton>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Archived section */}
      {archived.length > 0 && (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => setShowArchived((s) => !s)}
            className="self-start text-xs font-medium text-forest-muted underline-offset-2 hover:underline"
          >
            {showArchived ? "Sembunyikan" : "Tampilkan"} arsip ({archived.length})
          </button>
          {showArchived && (
            <Card compact className="flex flex-col gap-2">
              {archived.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-sand px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-forest">{h.name}</p>
                    <p className="text-xs text-forest-muted">
                      {h.category} · {formatFrequencyLabel(h)}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="soft"
                    disabled={restore.isPending}
                    onClick={() =>
                      restore.mutate(h.id, {
                        onSuccess: () => toast.success("Habit diaktifkan kembali"),
                      })
                    }
                  >
                    <RotateCcw size={13} aria-hidden />
                    Aktifkan
                  </Button>
                </div>
              ))}
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
