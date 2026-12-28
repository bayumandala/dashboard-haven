import { useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FastForward,
  Flag,
  MessageSquare,
  Minus,
  Pause,
  Play,
  Plus,
  Square,
} from "lucide-react";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { IconButton } from "../../components/ui/IconButton";
import { PanelSkeleton } from "../../components/ui/PanelSkeleton";
import { cn } from "../../lib/cn";
import { addDays, formatLongId, parseLocalDate, toLocalDate } from "../../lib/dates";
import { formatFrequencyLabel, isScheduledOnDate } from "../../lib/habitMath";
import type { Habit, HabitSubtask, HabitToday, LocalDate, RoutineTime } from "../../types/domain";
import { getHabitIcon, HABIT_COLOR_STYLES, OPERATOR_LABELS, ROUTINES } from "./habitMeta";
import {
  useHabitSubtasks,
  useHabitsToday,
  useSetHabitMetric,
  useSetHabitNote,
  useSetHabitStatus,
  useSubtaskLogsForDate,
  useToggleHabit,
  useToggleHabitSubtask,
} from "./useHabits";

const SHORT_WEEKDAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"] as const;

function mondayOfWeek(ld: LocalDate): LocalDate {
  const d = parseLocalDate(ld);
  const offset = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - offset);
  return toLocalDate(d);
}

export interface HabitTodayViewProps {
  today: LocalDate;
  search: string;
  categoryFilter: string;
  onOpenDetail: (habit: Habit, tab?: "calendar" | "stats" | "edit") => void;
  onOpenWizard: () => void;
}

function TimerControls({
  habit,
  date,
  currentMinutes,
}: {
  habit: HabitToday;
  date: LocalDate;
  currentMinutes: number;
}) {
  const setMetric = useSetHabitMetric();
  const [running, setRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [running]);

  function stopAndSave(): void {
    setRunning(false);
    const addedMin = Math.max(1, Math.round(elapsedSec / 60));
    setElapsedSec(0);
    setMetric.mutate({ habitId: habit.id, date, value: currentMinutes + addedMin });
  }

  const mm = String(Math.floor(elapsedSec / 60)).padStart(2, "0");
  const ss = String(elapsedSec % 60).padStart(2, "0");

  return (
    <div className="flex items-center gap-1.5">
      <span className="text-xs font-medium tabular-nums text-forest">
        {currentMinutes}
        {habit.targetMetric != null ? `/${habit.targetMetric}` : ""} mnt
      </span>
      {running || elapsedSec > 0 ? (
        <>
          <span className="rounded bg-sand/70 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-forest">
            {mm}:{ss}
          </span>
          <IconButton
            aria-label={running ? "Jeda timer" : "Lanjutkan timer"}
            onClick={() => setRunning((r) => !r)}
          >
            {running ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden />}
          </IconButton>
          <IconButton aria-label="Simpan waktu timer" onClick={stopAndSave}>
            <Square size={14} aria-hidden />
          </IconButton>
        </>
      ) : (
        <>
          <IconButton aria-label={`Mulai timer ${habit.name}`} onClick={() => setRunning(true)}>
            <Play size={14} aria-hidden />
          </IconButton>
          <Button
            type="button"
            variant="soft"
            className="h-7 px-2 text-xs"
            disabled={setMetric.isPending}
            onClick={() =>
              setMetric.mutate({ habitId: habit.id, date, value: currentMinutes + 5 })
            }
          >
            +5m
          </Button>
        </>
      )}
    </div>
  );
}

function HabitTodayItem({
  habit,
  date,
  subtasks,
  completedSubtaskIds,
  onOpenDetail,
}: {
  habit: HabitToday;
  date: LocalDate;
  subtasks: HabitSubtask[];
  completedSubtaskIds: Set<string>;
  onOpenDetail: (habit: Habit, tab?: "calendar" | "stats" | "edit") => void;
}) {
  const toggle = useToggleHabit();
  const setStatus = useSetHabitStatus();
  const setMetric = useSetHabitMetric();
  const setNote = useSetHabitNote();
  const toggleSubtask = useToggleHabitSubtask();

  const [expanded, setExpanded] = useState(habit.evaluationType === "checklist");
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState(habit.noteToday ?? "");

  const colorStyle = HABIT_COLOR_STYLES[habit.color] ?? HABIT_COLOR_STYLES.sage;
  const Icon = getHabitIcon(habit.icon);
  const isDone = habit.statusToday === "done" || habit.completedToday;
  const isSkipped = habit.statusToday === "skipped";
  const currentVal = habit.metricToday ?? 0;

  const doneSubtasks = subtasks.filter((s) => completedSubtaskIds.has(s.id)).length;

  function saveNote(): void {
    setNote.mutate({ habitId: habit.id, date, note: noteDraft });
    setNoteOpen(false);
  }

  return (
    <div
      className={cn(
        "rounded-[var(--radius-control)] border p-2.5 transition-colors",
        isDone
          ? "border-[var(--color-sage-strong)]/60 bg-sage-soft/45"
          : isSkipped
            ? "border-sand bg-sand/35 opacity-80"
            : "border-sand bg-cream/60 hover:bg-sand/25",
      )}
    >
      <div className="flex flex-wrap items-center gap-2.5">
        {/* Icon badge */}
        <button
          type="button"
          onClick={() => onOpenDetail(habit, "calendar")}
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-control)] border",
            colorStyle.badge,
          )}
          aria-label={`Buka detail ${habit.name}`}
        >
          <Icon size={16} aria-hidden />
        </button>

        {/* Title + meta */}
        <button
          type="button"
          onClick={() => onOpenDetail(habit, "calendar")}
          className="min-w-0 flex-1 text-left"
        >
          <div className="flex items-center gap-1.5">
            <span
              className={cn(
                "truncate text-sm font-semibold text-forest",
                isSkipped && "line-through text-forest-muted",
              )}
            >
              {habit.name}
            </span>
            {habit.priority > 1 && (
              <span
                title={`Prioritas ${habit.priority}`}
                className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1 py-0.5 text-[10px] font-semibold text-amber-900"
              >
                <Flag size={10} aria-hidden />
                P{habit.priority}
              </span>
            )}
            {isSkipped && <Badge variant="category">Skip</Badge>}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-forest-muted">
            <span>{habit.category}</span>
            <span>·</span>
            <span>{formatFrequencyLabel(habit)}</span>
            {habit.evaluationType === "numeric" && habit.targetMetric != null && (
              <>
                <span>·</span>
                <span>
                  {OPERATOR_LABELS[habit.goalOperator]} {habit.targetMetric}
                  {habit.unit ? ` ${habit.unit}` : ""}
                </span>
              </>
            )}
            {habit.evaluationType === "checklist" && (
              <>
                <span>·</span>
                <span>
                  {doneSubtasks}/{subtasks.length} langkah
                </span>
              </>
            )}
          </div>
        </button>

        {/* Evaluation controls */}
        <div className="flex items-center gap-1.5">
          {habit.evaluationType === "numeric" && (
            <div className="flex items-center gap-1">
              <IconButton
                aria-label={`Kurangi ${habit.name}`}
                disabled={setMetric.isPending || currentVal <= 0}
                onClick={() =>
                  setMetric.mutate({
                    habitId: habit.id,
                    date,
                    value: Math.max(0, currentVal - 1),
                  })
                }
              >
                <Minus size={14} aria-hidden />
              </IconButton>
              <span className="min-w-12 text-center text-xs font-semibold tabular-nums text-forest">
                {currentVal}
                {habit.targetMetric != null ? `/${habit.targetMetric}` : ""}
                {habit.unit ? ` ${habit.unit}` : ""}
              </span>
              <IconButton
                aria-label={`Tambah ${habit.name}`}
                disabled={setMetric.isPending}
                onClick={() =>
                  setMetric.mutate({ habitId: habit.id, date, value: currentVal + 1 })
                }
              >
                <Plus size={14} aria-hidden />
              </IconButton>
            </div>
          )}

          {habit.evaluationType === "timer" && (
            <TimerControls habit={habit} date={date} currentMinutes={currentVal} />
          )}

          {habit.evaluationType === "checklist" && (
            <Button
              type="button"
              variant="soft"
              className="h-7 px-2 text-xs"
              onClick={() => setExpanded((e) => !e)}
            >
              {doneSubtasks}/{subtasks.length}
              <ChevronDown
                size={14}
                className={cn("transition-transform", expanded && "rotate-180")}
                aria-hidden
              />
            </Button>
          )}

          {/* Skip button */}
          <IconButton
            aria-label={isSkipped ? `Batalkan skip ${habit.name}` : `Lewati ${habit.name}`}
            title={isSkipped ? "Batalkan skip" : "Lewati hari ini (streak aman)"}
            disabled={setStatus.isPending}
            onClick={() =>
              setStatus.mutate({
                habitId: habit.id,
                date,
                status: isSkipped ? "pending" : "skipped",
              })
            }
          >
            <FastForward
              size={14}
              className={cn(isSkipped && "text-amber-700")}
              aria-hidden
            />
          </IconButton>

          {/* Note toggle */}
          <IconButton
            aria-label={`Catatan ${habit.name}`}
            title={habit.noteToday ? `Catatan: ${habit.noteToday}` : "Tambah catatan"}
            onClick={() => {
              setNoteDraft(habit.noteToday ?? "");
              setNoteOpen((o) => !o);
            }}
          >
            <MessageSquare
              size={14}
              className={cn(habit.noteToday && "text-forest")}
              aria-hidden
            />
          </IconButton>

          {/* Primary done toggle */}
          <button
            type="button"
            aria-pressed={isDone}
            aria-label={`Tandai selesai: ${habit.name}`}
            disabled={toggle.isPending}
            onClick={() => toggle.mutate({ habitId: habit.id, date, completed: !isDone })}
            className={cn(
              "pressable inline-flex size-8 items-center justify-center rounded-[var(--radius-control)] border transition-colors",
              isDone
                ? colorStyle.active
                : "border-[var(--color-control-border)] bg-cream text-forest-muted hover:bg-sand/60",
            )}
          >
            {isDone && <Check size={16} aria-hidden />}
          </button>
        </div>
      </div>

      {/* Checklist items */}
      {habit.evaluationType === "checklist" && expanded && subtasks.length > 0 && (
        <div className="mt-2 flex flex-col gap-1 border-t border-sand/70 pt-2 pl-11">
          {subtasks.map((st) => {
            const checked = completedSubtaskIds.has(st.id);
            return (
              <label
                key={st.id}
                className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs text-forest hover:bg-sand/40"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={toggleSubtask.isPending}
                  onChange={() =>
                    toggleSubtask.mutate({
                      habitId: habit.id,
                      subtaskId: st.id,
                      date,
                      completed: !checked,
                    })
                  }
                  className="size-3.5 accent-forest"
                />
                <span className={cn(checked && "line-through text-forest-muted")}>
                  {st.title}
                </span>
              </label>
            );
          })}
        </div>
      )}

      {/* Daily note editor / preview */}
      {noteOpen ? (
        <div className="mt-2 flex items-center gap-2 border-t border-sand/70 pt-2 pl-11">
          <input
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") saveNote();
              if (e.key === "Escape") setNoteOpen(false);
            }}
            placeholder="Catatan singkat hari ini…"
            className="h-8 flex-1 rounded-[var(--radius-control)] border border-[var(--color-control-border)] bg-cream px-2.5 text-xs text-forest"
            autoFocus
          />
          <Button type="button" variant="soft" className="h-8 px-2.5 text-xs" onClick={saveNote}>
            Simpan
          </Button>
        </div>
      ) : habit.noteToday ? (
        <p className="mt-1.5 pl-11 text-xs italic text-forest-muted">“{habit.noteToday}”</p>
      ) : null}
    </div>
  );
}

export function HabitTodayView({
  today,
  search,
  categoryFilter,
  onOpenDetail,
  onOpenWizard,
}: HabitTodayViewProps) {
  const [selectedDate, setSelectedDate] = useState<LocalDate>(today);
  const [routineFilter, setRoutineFilter] = useState<RoutineTime | "Semua">("Semua");

  const weekStart = useMemo(() => mondayOfWeek(selectedDate), [selectedDate]);
  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart],
  );

  const { data: habits, isPending, isError } = useHabitsToday(selectedDate);
  const { data: allSubtasks = [] } = useHabitSubtasks();
  const { data: subtaskLogs = [] } = useSubtaskLogsForDate(selectedDate);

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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (habits ?? []).filter((h) => {
      if (!isScheduledOnDate(h, selectedDate)) return false;
      if (routineFilter !== "Semua" && h.routineTime !== routineFilter) return false;
      if (categoryFilter !== "Semua" && h.category !== categoryFilter) return false;
      if (q && !h.name.toLowerCase().includes(q) && !h.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [habits, selectedDate, routineFilter, categoryFilter, search]);

  const doneCount = filtered.filter((h) => h.statusToday === "done" || h.completedToday).length;

  return (
    <div className="flex flex-col gap-3">
      {/* Horizontal Date Strip ala HabitNow top_calendar */}
      <Card compact className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <IconButton
              aria-label="Minggu sebelumnya"
              onClick={() => setSelectedDate((d) => addDays(d, -7))}
            >
              <ChevronLeft size={16} aria-hidden />
            </IconButton>
            <span className="text-sm font-semibold text-forest">{formatLongId(selectedDate)}</span>
            <IconButton
              aria-label="Minggu berikutnya"
              onClick={() => setSelectedDate((d) => addDays(d, 7))}
            >
              <ChevronRight size={16} aria-hidden />
            </IconButton>
          </div>
          <div className="flex items-center gap-2">
            {selectedDate !== today && (
              <Button type="button" variant="soft" onClick={() => setSelectedDate(today)}>
                Hari Ini
              </Button>
            )}
            <Badge variant="category">
              {doneCount}/{filtered.length} selesai
            </Badge>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5" role="listbox" aria-label="Pilih tanggal">
          {weekDays.map((date, idx) => {
            const isSelected = date === selectedDate;
            const isToday = date === today;
            return (
              <button
                key={date}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => setSelectedDate(date)}
                className={cn(
                  "flex flex-col items-center rounded-[var(--radius-control)] border py-1.5 text-xs transition-colors",
                  isSelected
                    ? "border-forest bg-forest text-cream font-semibold"
                    : isToday
                      ? "border-[var(--color-sage-strong)] bg-sage-soft/60 text-forest font-semibold"
                      : "border-sand bg-cream/70 text-forest-muted hover:bg-sand/50",
                )}
              >
                <span className="text-[11px]">{SHORT_WEEKDAYS[idx]}</span>
                <span className="mt-0.5 text-sm tabular-nums">{date.slice(8)}</span>
              </button>
            );
          })}
        </div>

        {/* Routine chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(["Semua", ...ROUTINES] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRoutineFilter(r)}
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors",
                routineFilter === r
                  ? "border-forest bg-forest text-cream"
                  : "border-sand bg-cream text-forest-muted hover:bg-sand/50",
              )}
            >
              {r}
            </button>
          ))}
        </div>
      </Card>

      {/* Daily list */}
      <Card compact className="flex flex-col gap-3">
        {isPending ? (
          <PanelSkeleton shape="list" label="Memuat habit hari ini…" />
        ) : isError ? (
          <p className="text-sm text-danger">Gagal memuat daftar habit.</p>
        ) : filtered.length === 0 ? (
          <EmptyState
            compact
            title="Tidak ada habit terjadwal"
            description="Belum ada habit untuk tanggal dan filter yang dipilih."
            action={
              <Button type="button" variant="soft" onClick={onOpenWizard}>
                + Buat Habit Baru
              </Button>
            }
          />
        ) : (
          ROUTINES.map((routine) => {
            const group = filtered.filter((h) => h.routineTime === routine);
            if (group.length === 0) return null;
            return (
              <div key={routine} className="flex flex-col gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-forest-muted">
                  {routine}
                </h3>
                {group.map((habit) => (
                  <HabitTodayItem
                    key={`${habit.id}:${selectedDate}`}
                    habit={habit}
                    date={selectedDate}
                    subtasks={subtasksByHabit.get(habit.id) ?? []}
                    completedSubtaskIds={completedSubtaskIds}
                    onOpenDetail={onOpenDetail}
                  />
                ))}
              </div>
            );
          })
        )}
      </Card>
    </div>
  );
}
