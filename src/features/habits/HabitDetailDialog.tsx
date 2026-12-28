import { useEffect, useMemo, useState } from "react";
import {
  Archive,
  Check,
  ChevronLeft,
  ChevronRight,
  FastForward,
  Flame,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { IconButton } from "../../components/ui/IconButton";
import { cn } from "../../lib/cn";
import { addDays, parseLocalDate, toLocalDate } from "../../lib/dates";
import {
  computeHabitStats,
  formatFrequencyLabel,
  isScheduledOnDate,
  isoWeekday,
  parseIntervalConfig,
  parseWeekdaysConfig,
} from "../../lib/habitMath";
import type {
  Habit,
  HabitColor,
  HabitFrequencyType,
  HabitGoalOperator,
  LocalDate,
  RoutineTime,
} from "../../types/domain";
import {
  HABIT_CATEGORIES,
  HABIT_COLOR_STYLES,
  OPERATOR_LABELS,
  ROUTINES,
  WEEKDAY_OPTIONS,
} from "./habitMeta";
import {
  useAddHabitSubtask,
  useArchiveHabit,
  useDeleteHabit,
  useDeleteHabitSubtask,
  useHabitHistory,
  useHabitSubtasks,
  useResetHabitProgress,
  useRestoreHabit,
  useSetHabitMetric,
  useSetHabitNote,
  useSetHabitStatus,
  useUpdateHabit,
} from "./useHabits";

const inputClass =
  "h-9 w-full rounded-[var(--radius-control)] border border-[var(--color-control-border)] bg-cream px-3 text-sm text-forest placeholder:text-forest-muted";

export type HabitDetailTab = "calendar" | "stats" | "edit";

export interface HabitDetailDialogProps {
  habit: Habit | null;
  initialTab: HabitDetailTab;
  today: LocalDate;
  onClose: () => void;
}

export function HabitDetailDialog({
  habit,
  initialTab,
  today,
  onClose,
}: HabitDetailDialogProps) {
  const [tab, setTab] = useState<HabitDetailTab>(initialTab);
  const [viewYear, setViewYear] = useState(() => parseLocalDate(today).getFullYear());
  const [viewMonth, setViewMonth] = useState(() => parseLocalDate(today).getMonth());
  const [selectedDate, setSelectedDate] = useState<LocalDate>(today);
  const [noteDraft, setNoteDraft] = useState("");
  const [metricDraft, setMetricDraft] = useState("");
  const [newSubtask, setNewSubtask] = useState("");

  // Edit form state
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Umum");
  const [color, setColor] = useState<HabitColor>("sage");
  const [routineTime, setRoutineTime] = useState<RoutineTime>("Pagi");
  const [goalOperator, setGoalOperator] = useState<HabitGoalOperator>("at_least");
  const [targetMetric, setTargetMetric] = useState("");
  const [unit, setUnit] = useState("");
  const [frequencyType, setFrequencyType] = useState<HabitFrequencyType>("daily");
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [daysPerWeek, setDaysPerWeek] = useState(5);
  const [intervalEvery, setIntervalEvery] = useState(2);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [priority, setPriority] = useState(1);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, habit?.id]);

  useEffect(() => {
    if (!habit) return;
    setName(habit.name);
    setDescription(habit.description ?? "");
    setCategory(habit.category);
    setColor(habit.color);
    setRoutineTime(habit.routineTime);
    setGoalOperator(habit.goalOperator);
    setTargetMetric(habit.targetMetric != null ? String(habit.targetMetric) : "");
    setUnit(habit.unit ?? "");
    setFrequencyType(habit.frequencyType);
    setWeekdays(parseWeekdaysConfig(habit.frequencyConfig));
    setDaysPerWeek(habit.targetPerWeek);
    setIntervalEvery(parseIntervalConfig(habit.frequencyConfig));
    setStartDate(habit.startDate ?? "");
    setEndDate(habit.endDate ?? "");
    setPriority(habit.priority);
    setSelectedDate(today);
  }, [habit, today]);

  const { data: logs = [] } = useHabitHistory(habit?.id ?? null);
  const { data: subtasks = [] } = useHabitSubtasks(habit?.id);
  const setStatus = useSetHabitStatus();
  const setMetric = useSetHabitMetric();
  const setNote = useSetHabitNote();
  const update = useUpdateHabit();
  const archive = useArchiveHabit();
  const restore = useRestoreHabit();
  const resetProgress = useResetHabitProgress();
  const del = useDeleteHabit();
  const addSubtask = useAddHabitSubtask();
  const removeSubtask = useDeleteHabitSubtask();

  const logMap = useMemo(() => new Map(logs.map((l) => [l.logDate, l])), [logs]);
  const selectedLog = logMap.get(selectedDate);

  useEffect(() => {
    setNoteDraft(selectedLog?.note ?? "");
    setMetricDraft(selectedLog?.metricValue != null ? String(selectedLog.metricValue) : "");
  }, [selectedDate, selectedLog?.note, selectedLog?.metricValue]);

  const stats = useMemo(
    () => (habit ? computeHabitStats(habit, logs, today) : null),
    [habit, logs, today],
  );

  // Calendar month cells (Mon-first)
  const calendarCells = useMemo(() => {
    const first = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const firstIso = isoWeekday(toLocalDate(first));
    const blanks = Array.from({ length: firstIso - 1 }, () => null);
    const dates = Array.from({ length: daysInMonth }, (_, i) =>
      toLocalDate(new Date(viewYear, viewMonth, i + 1)),
    );
    return [...blanks, ...dates];
  }, [viewYear, viewMonth]);

  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}`;
  const monthNotes = useMemo(
    () =>
      logs
        .filter((l) => l.note && l.logDate.startsWith(monthPrefix))
        .sort((a, b) => (a.logDate < b.logDate ? 1 : -1)),
    [logs, monthPrefix],
  );

  // Last 8 weeks bar chart
  const weeklyBars = useMemo(() => {
    const bars: { label: string; count: number }[] = [];
    for (let w = 7; w >= 0; w -= 1) {
      const end = addDays(today, -w * 7);
      const start = addDays(end, -6);
      const count = logs.filter(
        (l) => (l.status === "done" || l.completed) && l.logDate >= start && l.logDate <= end,
      ).length;
      bars.push({ label: start.slice(5), count });
    }
    return bars;
  }, [logs, today]);

  if (!habit) return null;

  const colorStyle = HABIT_COLOR_STYLES[habit.color] ?? HABIT_COLOR_STYLES.sage;
  const monthLabel = new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
  }).format(new Date(viewYear, viewMonth, 1));

  function shiftMonth(delta: number): void {
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  }

  async function saveEdit(): Promise<void> {
    if (!habit) return;
    if (!name.trim()) {
      toast.error("Nama habit wajib diisi");
      return;
    }
    const frequencyConfig =
      frequencyType === "weekdays"
        ? JSON.stringify(weekdays)
        : frequencyType === "interval"
          ? JSON.stringify({ every: Math.max(1, intervalEvery) })
          : null;
    const computedTargetPerWeek =
      frequencyType === "daily"
        ? 7
        : frequencyType === "weekdays"
          ? Math.max(1, Math.min(7, weekdays.length))
          : frequencyType === "days_per_week"
            ? daysPerWeek
            : Math.max(1, Math.min(7, Math.round(7 / Math.max(1, intervalEvery))));

    try {
      await update.mutateAsync({
        id: habit.id,
        patch: {
          name: name.trim(),
          description: description.trim() || null,
          category,
          color,
          routineTime,
          goalOperator,
          targetMetric: targetMetric.trim() ? Number(targetMetric) : null,
          unit: unit.trim() || null,
          frequencyType,
          frequencyConfig,
          targetPerWeek: computedTargetPerWeek,
          startDate: startDate || null,
          endDate: endDate || null,
          priority,
        },
      });
      toast.success("Perubahan habit disimpan");
    } catch {
      toast.error("Gagal menyimpan perubahan");
    }
  }

  return (
    <Dialog
      open={Boolean(habit)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={habit.name}
      description={`${habit.category} · ${formatFrequencyLabel(habit)} · ${habit.routineTime}`}
      contentClassName="w-[min(95vw,40rem)]"
    >
      {/* 3 tabs ala activity_habit.xml */}
      <div className="mb-4 grid grid-cols-3 gap-1 rounded-[var(--radius-control)] bg-sand/50 p-1">
        {(
          [
            ["calendar", "Kalender"],
            ["stats", "Statistik"],
            ["edit", "Edit"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={cn(
              "rounded-[var(--radius-control)] py-1.5 text-xs font-semibold transition-colors",
              tab === key ? "bg-paper-raised text-forest shadow-xs" : "text-forest-muted hover:text-forest",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: CALENDAR */}
      {tab === "calendar" && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <IconButton aria-label="Bulan lalu" onClick={() => shiftMonth(-1)}>
              <ChevronLeft size={16} aria-hidden />
            </IconButton>
            <span className="text-sm font-semibold capitalize text-forest">{monthLabel}</span>
            <IconButton aria-label="Bulan depan" onClick={() => shiftMonth(1)}>
              <ChevronRight size={16} aria-hidden />
            </IconButton>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-forest-muted">
            {WEEKDAY_OPTIONS.map((w) => (
              <div key={w.value}>{w.short}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((date, idx) => {
              if (!date) return <div key={`blank-${idx}`} />;
              const log = logMap.get(date);
              const isDone = log?.status === "done" || log?.completed === true;
              const isSkipped = log?.status === "skipped";
              const scheduled = isScheduledOnDate(habit, date);
              const isSelected = date === selectedDate;
              return (
                <button
                  key={date}
                  type="button"
                  onClick={() => setSelectedDate(date)}
                  className={cn(
                    "relative flex h-9 flex-col items-center justify-center rounded-[var(--radius-control)] border text-xs tabular-nums transition-colors",
                    isDone
                      ? colorStyle.active
                      : isSkipped
                        ? "border-amber-300 bg-amber-50 text-amber-800"
                        : scheduled
                          ? "border-sand bg-cream text-forest hover:bg-sand/50"
                          : "border-dashed border-sand/60 text-forest-muted/50",
                    isSelected && "ring-2 ring-forest ring-offset-1",
                  )}
                >
                  <span>{Number(date.slice(8))}</span>
                  {log?.note && (
                    <span className="absolute bottom-0.5 size-1 rounded-full bg-forest" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Selected date quick editor */}
          <div className="flex flex-col gap-2 rounded-[var(--radius-control)] border border-sand bg-cream/60 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-forest">Tanggal: {selectedDate}</span>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant={selectedLog?.status === "done" || selectedLog?.completed ? "primary" : "soft"}
                  className="h-7 px-2.5 text-xs"
                  onClick={() =>
                    setStatus.mutate({
                      habitId: habit.id,
                      date: selectedDate,
                      status:
                        selectedLog?.status === "done" || selectedLog?.completed
                          ? "pending"
                          : "done",
                    })
                  }
                >
                  <Check size={12} aria-hidden />
                  Selesai
                </Button>
                <Button
                  type="button"
                  variant={selectedLog?.status === "skipped" ? "primary" : "soft"}
                  className="h-7 px-2.5 text-xs"
                  onClick={() =>
                    setStatus.mutate({
                      habitId: habit.id,
                      date: selectedDate,
                      status: selectedLog?.status === "skipped" ? "pending" : "skipped",
                    })
                  }
                >
                  <FastForward size={12} aria-hidden />
                  Skip
                </Button>
              </div>
            </div>

            {(habit.evaluationType === "numeric" || habit.evaluationType === "timer") && (
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={metricDraft}
                  onChange={(e) => setMetricDraft(e.target.value)}
                  placeholder={`Nilai (${habit.unit ?? "mnt"})`}
                  className="h-8 w-32 rounded border border-[var(--color-control-border)] bg-cream px-2 text-xs text-forest"
                />
                <Button
                  type="button"
                  variant="soft"
                  className="h-8 px-2.5 text-xs"
                  onClick={() =>
                    setMetric.mutate({
                      habitId: habit.id,
                      date: selectedDate,
                      value: metricDraft.trim() ? Number(metricDraft) : null,
                    })
                  }
                >
                  Simpan Nilai
                </Button>
              </div>
            )}

            <div className="flex items-center gap-2">
              <input
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Catatan untuk tanggal ini…"
                className="h-8 flex-1 rounded border border-[var(--color-control-border)] bg-cream px-2.5 text-xs text-forest"
              />
              <Button
                type="button"
                variant="soft"
                className="h-8 px-2.5 text-xs"
                onClick={() =>
                  setNote.mutate(
                    { habitId: habit.id, date: selectedDate, note: noteDraft },
                    { onSuccess: () => toast.success("Catatan disimpan") },
                  )
                }
              >
                Simpan Catatan
              </Button>
            </div>
          </div>

          {/* Streak + Description + Month notes ala fragment_habit_calendar.xml */}
          {stats && (
            <div className="flex items-center justify-between rounded-[var(--radius-control)] border border-sand px-3 py-2 text-xs">
              <span className="font-medium text-forest-muted">Streak aktif</span>
              <span className="inline-flex items-center gap-1 font-semibold text-forest">
                <Flame size={13} className="text-amber-600" aria-hidden />
                {stats.currentStreak} hari (terbaik: {stats.bestStreak} hari)
              </span>
            </div>
          )}

          {habit.description && (
            <div className="rounded-[var(--radius-control)] border border-sand px-3 py-2">
              <p className="text-xs font-medium text-forest-muted">Deskripsi</p>
              <p className="mt-0.5 text-sm text-forest">{habit.description}</p>
            </div>
          )}

          <div>
            <p className="mb-1.5 text-xs font-semibold text-forest">Catatan bulan ini</p>
            {monthNotes.length === 0 ? (
              <p className="text-xs text-forest-muted">Belum ada catatan pada bulan ini.</p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {monthNotes.map((l) => (
                  <div
                    key={l.logDate}
                    className="rounded border border-sand/80 bg-cream/60 px-2.5 py-1.5 text-xs"
                  >
                    <span className="font-semibold text-forest">{l.logDate}: </span>
                    <span className="text-forest-muted">{l.note}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: STATISTICS */}
      {tab === "stats" && stats && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { label: "Streak Aktif", value: `${stats.currentStreak}h` },
              { label: "Streak Terbaik", value: `${stats.bestStreak}h` },
              { label: "Capaian 30h", value: `${stats.rate30}%` },
              { label: "Total Selesai", value: `${stats.totalDone}` },
            ].map((m) => (
              <div
                key={m.label}
                className="rounded-[var(--radius-control)] border border-sand bg-cream/60 p-3 text-center"
              >
                <p className="text-[11px] text-forest-muted">{m.label}</p>
                <p className="mt-1 text-lg font-bold tabular-nums text-forest">{m.value}</p>
              </div>
            ))}
          </div>

          <div className="rounded-[var(--radius-control)] border border-sand p-3">
            <p className="mb-3 text-xs font-semibold text-forest">
              Tren 8 Minggu Terakhir (hari selesai / minggu)
            </p>
            <div className="grid h-28 grid-cols-8 items-end gap-2">
              {weeklyBars.map((b) => {
                const hPct = Math.round((Math.min(7, b.count) / 7) * 100);
                return (
                  <div key={b.label} className="flex h-full flex-col items-center justify-end gap-1">
                    <span className="text-[10px] font-semibold tabular-nums text-forest">
                      {b.count}
                    </span>
                    <div className="flex h-16 w-full items-end rounded bg-sand/50 p-0.5">
                      <div
                        className={cn("w-full rounded-xs transition-all", colorStyle.dot)}
                        style={{ height: `${Math.max(hPct, b.count > 0 ? 12 : 0)}%` }}
                      />
                    </div>
                    <span className="text-[10px] tabular-nums text-forest-muted">{b.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-forest-muted">
            <Badge variant="category">Selesai: {stats.totalDone}</Badge>
            <Badge variant="category">Skip: {stats.totalSkipped}</Badge>
            <Badge variant="category">Target: {formatFrequencyLabel(habit)}</Badge>
          </div>
        </div>
      )}

      {/* TAB 3: EDIT */}
      {tab === "edit" && (
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-forest">Nama Habit*</span>
            <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-forest">Deskripsi</span>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-[var(--radius-control)] border border-[var(--color-control-border)] bg-cream p-2 text-sm text-forest"
            />
          </label>

          <div className="grid grid-cols-3 gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-forest">Kategori</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={inputClass}
              >
                {HABIT_CATEGORIES.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-forest">Warna</span>
              <select
                value={color}
                onChange={(e) => setColor(e.target.value as HabitColor)}
                className={inputClass}
              >
                {(Object.keys(HABIT_COLOR_STYLES) as HabitColor[]).map((c) => (
                  <option key={c} value={c}>
                    {HABIT_COLOR_STYLES[c].label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-forest">Rutinitas</span>
              <select
                value={routineTime}
                onChange={(e) => setRoutineTime(e.target.value as RoutineTime)}
                className={inputClass}
              >
                {ROUTINES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {(habit.evaluationType === "numeric" || habit.evaluationType === "timer") && (
            <div className="grid grid-cols-3 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-forest">Kondisi</span>
                <select
                  value={goalOperator}
                  onChange={(e) => setGoalOperator(e.target.value as HabitGoalOperator)}
                  className={inputClass}
                >
                  {(Object.keys(OPERATOR_LABELS) as HabitGoalOperator[]).map((op) => (
                    <option key={op} value={op}>
                      {OPERATOR_LABELS[op]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-forest">Target</span>
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={targetMetric}
                  onChange={(e) => setTargetMetric(e.target.value)}
                  className={inputClass}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-forest">Satuan</span>
                <input value={unit} onChange={(e) => setUnit(e.target.value)} className={inputClass} />
              </label>
            </div>
          )}

          {habit.evaluationType === "checklist" && (
            <div className="flex flex-col gap-2 rounded-[var(--radius-control)] border border-sand p-2.5">
              <span className="text-xs font-semibold text-forest">Checklist Sub-item</span>
              {subtasks.map((st) => (
                <div key={st.id} className="flex items-center justify-between text-xs text-forest">
                  <span>{st.title}</span>
                  <button
                    type="button"
                    onClick={() => removeSubtask.mutate(st.id)}
                    className="p-1 text-forest-muted hover:text-danger"
                    aria-label={`Hapus ${st.title}`}
                  >
                    <Trash2 size={13} aria-hidden />
                  </button>
                </div>
              ))}
              <div className="flex gap-1.5">
                <input
                  value={newSubtask}
                  onChange={(e) => setNewSubtask(e.target.value)}
                  placeholder="Tambah langkah baru…"
                  className="h-8 flex-1 rounded border border-[var(--color-control-border)] bg-cream px-2 text-xs text-forest"
                />
                <Button
                  type="button"
                  variant="soft"
                  className="h-8 px-2 text-xs"
                  onClick={() => {
                    if (!newSubtask.trim()) return;
                    addSubtask.mutate({ habitId: habit.id, title: newSubtask });
                    setNewSubtask("");
                  }}
                >
                  <Plus size={13} aria-hidden />
                  Tambah
                </Button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-forest">Frekuensi</span>
              <select
                value={frequencyType}
                onChange={(e) => setFrequencyType(e.target.value as HabitFrequencyType)}
                className={inputClass}
              >
                <option value="daily">Setiap hari</option>
                <option value="weekdays">Hari tertentu</option>
                <option value="days_per_week">X hari per minggu</option>
                <option value="interval">Setiap N hari</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-forest">Prioritas (1–5)</span>
              <input
                type="number"
                min={1}
                max={5}
                value={priority}
                onChange={(e) => setPriority(Math.max(1, Math.min(5, Number(e.target.value) || 1)))}
                className={inputClass}
              />
            </label>
          </div>

          {frequencyType === "weekdays" && (
            <div className="grid grid-cols-7 gap-1">
              {WEEKDAY_OPTIONS.map((d) => {
                const active = weekdays.includes(d.value);
                return (
                  <button
                    key={d.value}
                    type="button"
                    onClick={() =>
                      setWeekdays((prev) =>
                        prev.includes(d.value)
                          ? prev.length > 1
                            ? prev.filter((x) => x !== d.value)
                            : prev
                          : [...prev, d.value].sort((a, b) => a - b),
                      )
                    }
                    className={cn(
                      "rounded border py-1 text-xs font-medium",
                      active ? "border-forest bg-forest text-cream" : "border-sand bg-cream text-forest-muted",
                    )}
                  >
                    {d.short}
                  </button>
                );
              })}
            </div>
          )}

          {frequencyType === "days_per_week" && (
            <label className="flex items-center gap-2 text-xs text-forest">
              <span>Target mingguan:</span>
              <input
                type="number"
                min={1}
                max={7}
                value={daysPerWeek}
                onChange={(e) => setDaysPerWeek(Math.max(1, Math.min(7, Number(e.target.value) || 1)))}
                className="h-8 w-16 rounded border border-[var(--color-control-border)] bg-cream px-2 text-center"
              />
              <span>hari / minggu</span>
            </label>
          )}

          {frequencyType === "interval" && (
            <label className="flex items-center gap-2 text-xs text-forest">
              <span>Setiap</span>
              <input
                type="number"
                min={1}
                max={30}
                value={intervalEvery}
                onChange={(e) => setIntervalEvery(Math.max(1, Number(e.target.value) || 1))}
                className="h-8 w-16 rounded border border-[var(--color-control-border)] bg-cream px-2 text-center"
              />
              <span>hari</span>
            </label>
          )}

          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-forest">Tanggal mulai</span>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={inputClass} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-forest">Tanggal selesai</span>
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className={inputClass} />
            </label>
          </div>

          <div className="flex justify-end pt-1">
            <Button type="button" variant="primary" disabled={update.isPending} onClick={() => void saveEdit()}>
              Simpan Perubahan
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-sand pt-3">
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="soft"
                onClick={() => {
                  if (habit.isActive) {
                    archive.mutate(habit.id, {
                      onSuccess: () => {
                        toast.success("Habit diarsipkan");
                        onClose();
                      },
                    });
                  } else {
                    restore.mutate(habit.id, {
                      onSuccess: () => toast.success("Habit diaktifkan kembali"),
                    });
                  }
                }}
              >
                <Archive size={13} aria-hidden />
                {habit.isActive ? "Arsipkan" : "Aktifkan"}
              </Button>
              <Button
                type="button"
                variant="soft"
                onClick={() =>
                  resetProgress.mutate(habit.id, {
                    onSuccess: () => toast.success("Progres habit direset"),
                  })
                }
              >
                <RotateCcw size={13} aria-hidden />
                Reset Progres
              </Button>
            </div>
            <Button
              type="button"
              variant="danger"
              onClick={() =>
                del.mutate(habit.id, {
                  onSuccess: () => {
                    toast.success("Habit dihapus");
                    onClose();
                  },
                })
              }
            >
              <Trash2 size={13} aria-hidden />
              Hapus
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
