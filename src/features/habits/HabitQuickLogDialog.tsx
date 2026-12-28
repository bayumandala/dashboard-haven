import { useEffect, useState } from "react";
import {
  Check,
  CheckSquare,
  FastForward,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Square,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { IconButton } from "../../components/ui/IconButton";
import { cn } from "../../lib/cn";
import type { HabitSubtask, HabitToday, LocalDate } from "../../types/domain";
import { HABIT_COLOR_STYLES, OPERATOR_LABELS } from "./habitMeta";
import {
  useSetHabitMetric,
  useSetHabitNote,
  useSetHabitStatus,
  useToggleHabitSubtask,
} from "./useHabits";

export interface HabitQuickLogDialogProps {
  habit: HabitToday | null;
  date: LocalDate;
  subtasks: HabitSubtask[];
  completedSubtaskIds: Set<string>;
  onClose: () => void;
}

export function HabitQuickLogDialog({
  habit,
  date,
  subtasks,
  completedSubtaskIds,
  onClose,
}: HabitQuickLogDialogProps) {
  const setMetric = useSetHabitMetric();
  const setStatus = useSetHabitStatus();
  const setNote = useSetHabitNote();
  const toggleSubtask = useToggleHabitSubtask();

  const [draft, setDraft] = useState("0");
  const [noteDraft, setNoteDraft] = useState("");
  const [running, setRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!habit) return;
    setDraft(String(habit.metricToday ?? 0));
    setNoteDraft(habit.noteToday ?? "");
    setRunning(false);
    setElapsedSec(0);
  }, [habit?.id, habit?.metricToday, habit?.noteToday, date]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [running]);

  if (!habit) return null;

  const isChecklist = habit.evaluationType === "checklist";
  const isTimer = habit.evaluationType === "timer";
  const isNumeric = !isChecklist && !isTimer;
  const colorStyle = HABIT_COLOR_STYLES[habit.color] ?? HABIT_COLOR_STYLES.sage;
  const unitLabel = isTimer ? "mnt" : habit.unit ?? "";
  const target = habit.targetMetric;
  const numericVal = Math.max(0, Number(draft) || 0);
  const isSkipped = habit.statusToday === "skipped";

  const doneSubtasks = subtasks.filter((s) => completedSubtaskIds.has(s.id)).length;
  const requiredSubtasks =
    habit.checklistRequired && habit.checklistRequired > 0
      ? Math.min(habit.checklistRequired, subtasks.length)
      : subtasks.length;

  const progressPct = isChecklist
    ? requiredSubtasks > 0
      ? Math.min(100, Math.round((doneSubtasks / requiredSubtasks) * 100))
      : 0
    : target && target > 0
      ? Math.min(100, Math.round((numericVal / target) * 100))
      : numericVal > 0
        ? 100
        : 0;

  function applyNumeric(nextVal: number, closeAfter = false): void {
    const clean = Math.max(0, Math.round(nextVal * 100) / 100);
    setDraft(String(clean));
    if (closeAfter) {
      setMetric.mutate(
        { habitId: habit!.id, date, value: clean },
        {
          onSuccess: () => {
            if (noteDraft.trim() !== (habit!.noteToday ?? "")) {
              setNote.mutate({ habitId: habit!.id, date, note: noteDraft });
            }
            onClose();
          },
          onError: () => toast.error("Gagal menyimpan progres"),
        },
      );
    }
  }

  function handleSaveNumber(): void {
    const trimmed = draft.trim();
    const val = trimmed === "" ? null : Number(trimmed);
    if (val !== null && (Number.isNaN(val) || val < 0)) {
      toast.error("Masukkan angka yang valid");
      return;
    }
    setMetric.mutate(
      { habitId: habit!.id, date, value: val },
      {
        onSuccess: () => {
          if (noteDraft.trim() !== (habit!.noteToday ?? "")) {
            setNote.mutate({ habitId: habit!.id, date, note: noteDraft });
          }
          onClose();
        },
        onError: () => toast.error("Gagal menyimpan progres"),
      },
    );
  }

  function commitStopwatch(): void {
    setRunning(false);
    const addedMin = Math.max(1, Math.round(elapsedSec / 60));
    setElapsedSec(0);
    applyNumeric(numericVal + addedMin);
  }

  const mm = String(Math.floor(elapsedSec / 60)).padStart(2, "0");
  const ss = String(elapsedSec % 60).padStart(2, "0");

  const description = isChecklist
    ? `Selesaikan ${requiredSubtasks} dari ${subtasks.length} langkah · ${date}`
    : target != null
      ? `Target: ${OPERATOR_LABELS[habit.goalOperator]} ${target}${unitLabel ? ` ${unitLabel}` : ""} · ${date}`
      : `Catat progres · ${date}`;

  return (
    <Dialog
      open={Boolean(habit)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={habit.name}
      description={description}
      contentClassName="w-[min(92vw,26rem)]"
    >
      <div className="flex flex-col gap-4">
        {/* Progress bar */}
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-xs font-medium text-forest-muted">
            <span>Progres hari ini</span>
            <span className="font-semibold tabular-nums text-forest">
              {isChecklist
                ? `${doneSubtasks}/${subtasks.length} langkah`
                : `${numericVal}${target != null ? ` / ${target}` : ""}${unitLabel ? ` ${unitLabel}` : ""}`}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-sand">
            <div
              className={cn("h-full rounded-full transition-all", colorStyle.dot)}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* MODE 1: CHECKLIST SUB-ITEMS */}
        {isChecklist && (
          <div className="flex flex-col gap-1.5">
            {subtasks.length === 0 ? (
              <p className="rounded-[var(--radius-control)] border border-sand bg-cream p-3 text-xs text-forest-muted">
                Belum ada sub-item checklist. Tambahkan di halaman Kebiasaan &rarr; Edit.
              </p>
            ) : (
              subtasks.map((st) => {
                const checked = completedSubtaskIds.has(st.id);
                return (
                  <button
                    key={st.id}
                    type="button"
                    disabled={toggleSubtask.isPending}
                    onClick={() =>
                      toggleSubtask.mutate({
                        habitId: habit.id,
                        subtaskId: st.id,
                        date,
                        completed: !checked,
                      })
                    }
                    className={cn(
                      "flex items-center gap-2.5 rounded-[var(--radius-control)] border px-3 py-2 text-left text-sm transition-colors",
                      checked
                        ? "border-[var(--color-sage-strong)]/60 bg-sage-soft/50 text-forest"
                        : "border-sand bg-cream text-forest hover:bg-sand/40",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-5 shrink-0 items-center justify-center rounded border",
                        checked
                          ? colorStyle.active
                          : "border-[var(--color-control-border)] bg-paper-raised",
                      )}
                    >
                      {checked && <Check size={12} aria-hidden />}
                    </span>
                    <span className={cn("flex-1", checked && "line-through text-forest-muted")}>
                      {st.title}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        )}

        {/* MODE 2: NUMERIC OR TIMER */}
        {(isNumeric || isTimer) && (
          <div className="flex flex-col gap-3">
            {/* Big stepper ala dialog_quantity.xml */}
            <div className="flex items-center justify-center gap-3">
              <Button
                type="button"
                variant="soft"
                className="size-10 p-0"
                aria-label="Kurangi"
                onClick={() => applyNumeric(Math.max(0, numericVal - (isTimer ? 5 : 1)))}
              >
                <Minus size={18} aria-hidden />
              </Button>
              <div className="flex items-baseline gap-1.5">
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleSaveNumber();
                    }
                  }}
                  aria-label={`Nilai ${habit.name}`}
                  className="h-11 w-24 rounded-[var(--radius-control)] border border-[var(--color-control-border)] bg-cream px-2 text-center text-xl font-bold tabular-nums text-forest"
                  autoFocus
                />
                {unitLabel && <span className="text-sm text-forest-muted">{unitLabel}</span>}
              </div>
              <Button
                type="button"
                variant="soft"
                className="size-10 p-0"
                aria-label="Tambah"
                onClick={() => applyNumeric(numericVal + (isTimer ? 5 : 1))}
              >
                <Plus size={18} aria-hidden />
              </Button>
            </div>

            {/* Timer stopwatch mini */}
            {isTimer && (
              <div className="flex items-center justify-between rounded-[var(--radius-control)] border border-sand bg-cream/70 px-3 py-2">
                <span className="text-xs font-medium text-forest-muted">Stopwatch</span>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold tabular-nums text-forest">
                    {mm}:{ss}
                  </span>
                  <IconButton
                    aria-label={running ? "Jeda stopwatch" : "Mulai stopwatch"}
                    onClick={() => setRunning((r) => !r)}
                  >
                    {running ? <Pause size={15} aria-hidden /> : <Play size={15} aria-hidden />}
                  </IconButton>
                  {elapsedSec > 0 && (
                    <IconButton aria-label="Tambahkan ke durasi" onClick={commitStopwatch}>
                      <Square size={15} aria-hidden />
                    </IconButton>
                  )}
                </div>
              </div>
            )}

            {/* Quick increment chips */}
            <div className="flex flex-wrap justify-center gap-1.5">
              {isTimer ? (
                <>
                  <Button type="button" variant="soft" className="h-7 px-2.5 text-xs" onClick={() => applyNumeric(numericVal + 5)}>
                    +5 mnt
                  </Button>
                  <Button type="button" variant="soft" className="h-7 px-2.5 text-xs" onClick={() => applyNumeric(numericVal + 15)}>
                    +15 mnt
                  </Button>
                </>
              ) : (
                <>
                  <Button type="button" variant="soft" className="h-7 px-2.5 text-xs" onClick={() => applyNumeric(numericVal + 1)}>
                    +1
                  </Button>
                  {target != null && target >= 10 && (
                    <Button type="button" variant="soft" className="h-7 px-2.5 text-xs" onClick={() => applyNumeric(numericVal + 5)}>
                      +5
                    </Button>
                  )}
                </>
              )}
              {target != null && (
                <Button
                  type="button"
                  variant="soft"
                  className="h-7 px-2.5 text-xs"
                  onClick={() => applyNumeric(target, true)}
                >
                  <CheckSquare size={12} aria-hidden />
                  Penuhi ({target})
                </Button>
              )}
              {numericVal > 0 && (
                <Button
                  type="button"
                  variant="soft"
                  className="h-7 px-2 text-xs text-forest-muted"
                  onClick={() => applyNumeric(0)}
                >
                  <RotateCcw size={12} aria-hidden />
                  0
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Optional daily note */}
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-forest-muted">Catatan (opsional)</span>
          <input
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            placeholder="Catatan singkat hari ini…"
            className="h-8 rounded-[var(--radius-control)] border border-[var(--color-control-border)] bg-cream px-2.5 text-xs text-forest"
          />
        </label>

        {/* Footer actions */}
        <div className="flex items-center justify-between border-t border-sand pt-3">
          <Button
            type="button"
            variant="soft"
            className="h-8 px-2.5 text-xs"
            disabled={setStatus.isPending}
            onClick={() =>
              setStatus.mutate(
                { habitId: habit.id, date, status: isSkipped ? "pending" : "skipped" },
                { onSuccess: () => onClose() },
              )
            }
          >
            <FastForward size={13} aria-hidden />
            {isSkipped ? "Batal Skip" : "Skip Hari Ini"}
          </Button>

          {isChecklist ? (
            <Button
              type="button"
              variant="primary"
              className="h-8 px-3 text-xs"
              onClick={() => {
                if (noteDraft.trim() !== (habit.noteToday ?? "")) {
                  setNote.mutate({ habitId: habit.id, date, note: noteDraft });
                }
                onClose();
              }}
            >
              Selesai
            </Button>
          ) : (
            <Button
              type="button"
              variant="primary"
              className="h-8 px-3 text-xs"
              disabled={setMetric.isPending}
              onClick={handleSaveNumber}
            >
              Simpan
            </Button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
