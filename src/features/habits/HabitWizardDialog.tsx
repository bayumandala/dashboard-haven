import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../../components/ui/Button";
import { toastCreated } from "../../components/ui/createdToast";
import { Dialog } from "../../components/ui/Dialog";
import { cn } from "../../lib/cn";
import { todayLocal } from "../../lib/dates";
import type {
  HabitColor,
  HabitEvaluationType,
  HabitFrequencyType,
  HabitGoalOperator,
  LocalDate,
  RoutineTime,
} from "../../types/domain";
import {
  EVALUATION_META,
  HABIT_CATEGORIES,
  HABIT_COLOR_STYLES,
  OPERATOR_LABELS,
  ROUTINES,
  WEEKDAY_OPTIONS,
  getHabitIcon,
} from "./habitMeta";
import { useArchiveHabit, useCreateHabit } from "./useHabits";

const inputClass =
  "h-9 w-full rounded-[var(--radius-control)] border border-[var(--color-control-border)] bg-cream px-3 text-sm text-forest placeholder:text-forest-muted";

export interface HabitWizardDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function HabitWizardDialog({ open, onOpenChange }: HabitWizardDialogProps) {
  const create = useCreateHabit();
  const archive = useArchiveHabit();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [category, setCategory] = useState<string>("Kesehatan");
  const [icon, setIcon] = useState<string>("heart");
  const [color, setColor] = useState<HabitColor>("sage");
  const [routineTime, setRoutineTime] = useState<RoutineTime>("Pagi");

  const [evaluationType, setEvaluationType] = useState<HabitEvaluationType>("boolean");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [goalOperator, setGoalOperator] = useState<HabitGoalOperator>("at_least");
  const [targetMetric, setTargetMetric] = useState("");
  const [unit, setUnit] = useState("");
  const [subtasks, setSubtasks] = useState<string[]>([""]);
  const [checklistRequired, setChecklistRequired] = useState("");

  const [frequencyType, setFrequencyType] = useState<HabitFrequencyType>("daily");
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [daysPerWeek, setDaysPerWeek] = useState(5);
  const [intervalEvery, setIntervalEvery] = useState(2);
  const [startDate, setStartDate] = useState<LocalDate>(() => todayLocal());
  const [endDate, setEndDate] = useState("");
  const [priority, setPriority] = useState(1);

  function reset(): void {
    setStep(1);
    setCategory("Kesehatan");
    setIcon("heart");
    setColor("sage");
    setRoutineTime("Pagi");
    setEvaluationType("boolean");
    setName("");
    setDescription("");
    setGoalOperator("at_least");
    setTargetMetric("");
    setUnit("");
    setSubtasks([""]);
    setChecklistRequired("");
    setFrequencyType("daily");
    setWeekdays([1, 2, 3, 4, 5]);
    setDaysPerWeek(5);
    setIntervalEvery(2);
    setStartDate(todayLocal());
    setEndDate("");
    setPriority(1);
  }

  function handleClose(nextOpen: boolean): void {
    if (!nextOpen) reset();
    onOpenChange(nextOpen);
  }

  function toggleWeekday(day: number): void {
    setWeekdays((prev) => {
      if (prev.includes(day)) {
        return prev.length > 1 ? prev.filter((d) => d !== day) : prev;
      }
      return [...prev, day].sort((a, b) => a - b);
    });
  }

  function validateStep3(): boolean {
    if (!name.trim()) {
      toast.error("Nama habit wajib diisi");
      return false;
    }
    if (evaluationType === "numeric" || evaluationType === "timer") {
      const n = Number(targetMetric);
      if (!targetMetric.trim() || Number.isNaN(n) || n <= 0) {
        toast.error("Masukkan target angka yang valid (> 0)");
        return false;
      }
    }
    if (evaluationType === "checklist") {
      const valid = subtasks.map((s) => s.trim()).filter(Boolean);
      if (valid.length === 0) {
        toast.error("Tambahkan minimal 1 item checklist");
        return false;
      }
    }
    return true;
  }

  async function handleSubmit(): Promise<void> {
    if (!validateStep3()) {
      setStep(3);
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

    const validSubtasks =
      evaluationType === "checklist" ? subtasks.map((s) => s.trim()).filter(Boolean) : [];
    const reqSubtasks =
      evaluationType === "checklist" && checklistRequired.trim()
        ? Math.max(1, Math.min(validSubtasks.length, Number(checklistRequired)))
        : null;

    try {
      const created = await create.mutateAsync({
        name: name.trim(),
        description: description.trim() || null,
        category,
        color,
        icon,
        routineTime,
        evaluationType,
        goalOperator,
        targetMetric:
          evaluationType === "numeric" || evaluationType === "timer"
            ? Number(targetMetric)
            : null,
        unit:
          evaluationType === "timer"
            ? "mnt"
            : evaluationType === "numeric"
              ? unit.trim() || null
              : null,
        frequencyType,
        frequencyConfig,
        targetPerWeek: computedTargetPerWeek,
        startDate: startDate || null,
        endDate: endDate || null,
        priority,
        checklistRequired: reqSubtasks,
        subtasks: validSubtasks,
      });
      toastCreated("Habit dibuat", created.name, () => archive.mutateAsync(created.id));
      handleClose(false);
    } catch {
      toast.error("Gagal membuat habit");
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={handleClose}
      title="Habit Baru"
      description={`Langkah ${step} dari 4 — Ikuti alur HabitNow`}
      contentClassName="w-[min(94vw,36rem)]"
    >
      {/* Stepper indicator */}
      <div className="mb-4 grid grid-cols-4 gap-1.5" aria-hidden>
        {[1, 2, 3, 4].map((s) => (
          <div
            key={s}
            className={cn(
              "h-1.5 rounded-full transition-colors",
              s <= step ? "bg-forest" : "bg-sand",
            )}
          />
        ))}
      </div>

      {/* Step 1: Category, Color, Routine */}
      {step === 1 && (
        <div className="flex flex-col gap-4">
          <div>
            <p className="mb-2 text-sm font-medium text-forest">Pilih kategori</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {HABIT_CATEGORIES.map((cat) => {
                const Icon = getHabitIcon(cat.icon);
                const selected = category === cat.name;
                return (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => {
                      setCategory(cat.name);
                      setIcon(cat.icon);
                      setColor(cat.color);
                    }}
                    className={cn(
                      "flex flex-col items-center gap-1.5 rounded-[var(--radius-control)] border p-2.5 text-xs font-medium transition-colors",
                      selected
                        ? "border-forest bg-forest text-cream"
                        : "border-sand bg-cream text-forest hover:bg-sand/50",
                    )}
                  >
                    <Icon size={18} aria-hidden />
                    <span>{cat.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-forest">Warna aksen</p>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(HABIT_COLOR_STYLES) as HabitColor[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
                    color === c
                      ? "border-forest bg-sand/70 text-forest"
                      : "border-sand bg-cream text-forest-muted",
                  )}
                >
                  <span className={cn("size-2.5 rounded-full", HABIT_COLOR_STYLES[c].dot)} />
                  {HABIT_COLOR_STYLES[c].label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-forest">Waktu rutinitas</p>
            <div className="grid grid-cols-3 gap-2">
              {ROUTINES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoutineTime(r)}
                  className={cn(
                    "rounded-[var(--radius-control)] border py-2 text-xs font-medium",
                    routineTime === r
                      ? "border-forest bg-forest text-cream"
                      : "border-sand bg-cream text-forest hover:bg-sand/50",
                  )}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Step 2: Evaluation Type */}
      {step === 2 && (
        <div className="flex flex-col gap-2">
          <p className="mb-1 text-sm font-medium text-forest">
            Bagaimana progres habit ini dievaluasi?
          </p>
          {(Object.keys(EVALUATION_META) as HabitEvaluationType[]).map((type) => {
            const meta = EVALUATION_META[type];
            const Icon = meta.icon;
            const selected = evaluationType === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => {
                  setEvaluationType(type);
                  if (type === "timer" && !targetMetric) setTargetMetric("30");
                  if (type === "numeric" && !targetMetric) setTargetMetric("8");
                }}
                className={cn(
                  "flex items-start gap-3 rounded-[var(--radius-control)] border p-3 text-left transition-colors",
                  selected
                    ? "border-forest bg-sage-soft/50 text-forest"
                    : "border-sand bg-cream text-forest hover:bg-sand/40",
                )}
              >
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded bg-sand/70 text-forest">
                  <Icon size={16} aria-hidden />
                </span>
                <div>
                  <p className="text-sm font-semibold">{meta.label}</p>
                  <p className="text-xs text-forest-muted">{meta.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Step 3: Name, Goal / Checklist */}
      {step === 3 && (
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-forest">Nama Habit*</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Minum air, Baca buku, Olahraga"
              className={inputClass}
              autoFocus
            />
          </label>

          {(evaluationType === "numeric" || evaluationType === "timer") && (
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
                <span className="text-xs font-medium text-forest">
                  {evaluationType === "timer" ? "Target (menit)*" : "Target*"}
                </span>
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={targetMetric}
                  onChange={(e) => setTargetMetric(e.target.value)}
                  className={inputClass}
                />
              </label>
              {evaluationType === "numeric" && (
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-forest">Satuan</span>
                  <input
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="gelas, hal"
                    className={inputClass}
                  />
                </label>
              )}
            </div>
          )}

          {evaluationType === "checklist" && (
            <div className="flex flex-col gap-2 rounded-[var(--radius-control)] border border-sand p-3">
              <span className="text-xs font-medium text-forest">Daftar item checklist*</span>
              {subtasks.map((item, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <input
                    value={item}
                    onChange={(e) =>
                      setSubtasks((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                    }
                    placeholder={`Langkah ${idx + 1}`}
                    className={inputClass}
                  />
                  {subtasks.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setSubtasks((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-2 text-forest-muted hover:text-danger"
                      aria-label="Hapus item"
                    >
                      <Trash2 size={14} aria-hidden />
                    </button>
                  )}
                </div>
              ))}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <Button
                  type="button"
                  variant="soft"
                  onClick={() => setSubtasks((prev) => [...prev, ""])}
                >
                  <Plus size={13} aria-hidden />
                  Tambah item
                </Button>
                <label className="flex items-center gap-1.5 text-xs text-forest-muted">
                  <span>Minimal selesai:</span>
                  <input
                    type="number"
                    min="1"
                    max={subtasks.length}
                    value={checklistRequired}
                    onChange={(e) => setChecklistRequired(e.target.value)}
                    placeholder="Semua"
                    className="h-7 w-16 rounded border border-[var(--color-control-border)] bg-cream px-2 text-xs text-forest"
                  />
                </label>
              </div>
            </div>
          )}

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-forest">Deskripsi (opsional)</span>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Catatan motivasi atau aturan singkat…"
              className="w-full rounded-[var(--radius-control)] border border-[var(--color-control-border)] bg-cream p-2.5 text-sm text-forest placeholder:text-forest-muted"
            />
          </label>
        </div>
      )}

      {/* Step 4: Frequency & Schedule */}
      {step === 4 && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-forest">Seberapa sering?</p>
            {(
              [
                ["daily", "Setiap hari"],
                ["weekdays", "Hari tertentu dalam seminggu"],
                ["days_per_week", "Beberapa hari per minggu (fleksibel)"],
                ["interval", "Ulangi setiap N hari"],
              ] as const
            ).map(([val, label]) => (
              <label
                key={val}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-[var(--radius-control)] border px-3 py-2 text-sm",
                  frequencyType === val
                    ? "border-forest bg-sage-soft/45 font-medium text-forest"
                    : "border-sand bg-cream text-forest",
                )}
              >
                <input
                  type="radio"
                  name="freq"
                  checked={frequencyType === val}
                  onChange={() => setFrequencyType(val)}
                  className="accent-forest"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          {frequencyType === "weekdays" && (
            <div className="grid grid-cols-7 gap-1">
              {WEEKDAY_OPTIONS.map((d) => {
                const active = weekdays.includes(d.value);
                return (
                  <button
                    key={d.value}
                    type="button"
                    onClick={() => toggleWeekday(d.value)}
                    className={cn(
                      "rounded-[var(--radius-control)] border py-1.5 text-xs font-medium",
                      active
                        ? "border-forest bg-forest text-cream"
                        : "border-sand bg-cream text-forest-muted",
                    )}
                  >
                    {d.short}
                  </button>
                );
              })}
            </div>
          )}

          {frequencyType === "days_per_week" && (
            <label className="flex items-center gap-2 text-sm text-forest">
              <span>Target:</span>
              <input
                type="number"
                min={1}
                max={7}
                value={daysPerWeek}
                onChange={(e) => setDaysPerWeek(Math.max(1, Math.min(7, Number(e.target.value) || 1)))}
                className="h-8 w-16 rounded border border-[var(--color-control-border)] bg-cream px-2 text-center text-sm"
              />
              <span>hari per minggu</span>
            </label>
          )}

          {frequencyType === "interval" && (
            <label className="flex items-center gap-2 text-sm text-forest">
              <span>Setiap</span>
              <input
                type="number"
                min={1}
                max={30}
                value={intervalEvery}
                onChange={(e) => setIntervalEvery(Math.max(1, Number(e.target.value) || 1))}
                className="h-8 w-16 rounded border border-[var(--color-control-border)] bg-cream px-2 text-center text-sm"
              />
              <span>hari sekali</span>
            </label>
          )}

          <div className="grid grid-cols-3 gap-2 border-t border-sand pt-3">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-forest">Mulai</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={inputClass}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-forest">Selesai (opsional)</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className={inputClass}
              />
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
        </div>
      )}

      {/* Navigation buttons */}
      <div className="mt-5 flex items-center justify-between border-t border-sand pt-3">
        <Button
          type="button"
          variant="soft"
          disabled={step === 1}
          onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : s))}
        >
          Kembali
        </Button>
        {step < 4 ? (
          <Button
            type="button"
            variant="primary"
            onClick={() => {
              if (step === 3 && !validateStep3()) return;
              setStep((s) => (s < 4 ? ((s + 1) as 1 | 2 | 3 | 4) : s));
            }}
          >
            Lanjut
          </Button>
        ) : (
          <Button
            type="button"
            variant="primary"
            disabled={create.isPending}
            onClick={() => void handleSubmit()}
          >
            Simpan Habit
          </Button>
        )}
      </div>
    </Dialog>
  );
}
