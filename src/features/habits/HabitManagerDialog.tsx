import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import type { Habit, RoutineTime } from "../../types/domain";
import {
  useAllHabits,
  useArchiveHabit,
  useCreateHabit,
  useRestoreHabit,
  useUpdateHabit,
} from "./useHabits";

const ROUTINES: readonly RoutineTime[] = ["Pagi", "Siang", "Malam"];
const inputClass =
  "h-9 w-full rounded-[var(--radius-control)] border border-sand bg-cream px-3 text-sm text-forest placeholder:text-forest-muted/60";

function parseMetric(raw: string): number | null | undefined {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const value = Number(trimmed);
  return Number.isNaN(value) ? undefined : value;
}

function HabitEditRow({ habit }: { habit: Habit }) {
  const update = useUpdateHabit();
  const archive = useArchiveHabit();
  const [name, setName] = useState(habit.name);
  const [targetPerWeek, setTargetPerWeek] = useState(String(habit.targetPerWeek));
  const [routineTime, setRoutineTime] = useState<RoutineTime>(habit.routineTime);
  const [targetMetric, setTargetMetric] = useState(
    habit.targetMetric !== null ? String(habit.targetMetric) : "",
  );
  const [unit, setUnit] = useState(habit.unit ?? "");

  async function save(): Promise<void> {
    const metric = parseMetric(targetMetric);
    if (!name.trim() || metric === undefined) {
      toast.error("Nama wajib diisi dan metrik harus angka valid");
      return;
    }
    try {
      await update.mutateAsync({
        id: habit.id,
        patch: {
          name: name.trim(),
          targetPerWeek: Number(targetPerWeek),
          routineTime,
          targetMetric: metric,
          unit: unit.trim() || null,
        },
      });
      toast.success("Habit disimpan");
    } catch {
      toast.error("Gagal menyimpan habit");
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-[var(--radius-control)] border border-sand p-3">
      <label className="flex flex-col gap-1">
        <span className="text-xs font-medium text-forest">Nama*</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={inputClass}
          aria-label={`Nama habit ${habit.name}`}
        />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-forest">Target/minggu</span>
          <select
            value={targetPerWeek}
            onChange={(e) => setTargetPerWeek(e.target.value)}
            className={inputClass}
            aria-label={`Target per minggu ${habit.name}`}
          >
            {[1, 2, 3, 4, 5, 6, 7].map((n) => (
              <option key={n} value={n}>
                {n}x
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-forest">Waktu rutinitas</span>
          <select
            value={routineTime}
            onChange={(e) => setRoutineTime(e.target.value as RoutineTime)}
            className={inputClass}
            aria-label={`Waktu rutinitas ${habit.name}`}
          >
            {ROUTINES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-forest">Target metrik</span>
          <input
            type="number"
            step="0.1"
            min="0"
            value={targetMetric}
            onChange={(e) => setTargetMetric(e.target.value)}
            className={inputClass}
            aria-label={`Target metrik ${habit.name}`}
            placeholder="(opsional)"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-forest">Satuan</span>
          <input
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            className={inputClass}
            aria-label={`Satuan ${habit.name}`}
            placeholder="(opsional)"
          />
        </label>
      </div>
      <div className="flex items-center justify-end gap-2">
        <Button
          type="button"
          variant="danger"
          disabled={archive.isPending}
          onClick={() =>
            archive.mutate(habit.id, {
              onSuccess: () => toast.success("Habit diarsipkan"),
              onError: () => toast.error("Gagal mengarsipkan habit"),
            })
          }
        >
          Arsipkan
        </Button>
        <Button
          type="button"
          variant="soft"
          disabled={update.isPending || !name.trim()}
          onClick={() => void save()}
        >
          Simpan
        </Button>
      </div>
    </div>
  );
}

export interface HabitManagerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function HabitManagerDialog({ open, onOpenChange }: HabitManagerDialogProps) {
  const { data: habits } = useAllHabits();
  const create = useCreateHabit();
  const restore = useRestoreHabit();

  const [name, setName] = useState("");
  const [targetPerWeek, setTargetPerWeek] = useState("5");
  const [routineTime, setRoutineTime] = useState<RoutineTime>("Pagi");
  const [targetMetric, setTargetMetric] = useState("");
  const [unit, setUnit] = useState("");

  const active = (habits ?? []).filter((h) => h.isActive);
  const archived = (habits ?? []).filter((h) => !h.isActive);

  async function handleCreate(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    const metric = parseMetric(targetMetric);
    if (!name.trim() || metric === undefined) {
      toast.error("Nama wajib diisi dan metrik harus angka valid");
      return;
    }
    try {
      await create.mutateAsync({
        name: name.trim(),
        targetPerWeek: Number(targetPerWeek),
        routineTime,
        targetMetric: metric,
        unit: unit.trim() || null,
      });
      toast.success("Habit ditambahkan");
      setName("");
      setTargetMetric("");
      setUnit("");
    } catch {
      toast.error("Gagal menambah habit");
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Kelola Habit"
      description="Tambah, ubah, atau arsipkan habit harian."
    >
      <div className="flex flex-col gap-4">
        <section className="flex flex-col gap-2" aria-label="Habit aktif">
          <h3 className="text-sm font-medium text-forest">Habit Aktif</h3>
          {active.length === 0 ? (
            <p className="text-sm text-forest-muted">Belum ada habit aktif.</p>
          ) : (
            active.map((habit) => (
              <HabitEditRow
                key={`${habit.id}:${habit.name}:${habit.targetPerWeek}:${habit.routineTime}:${habit.targetMetric}:${habit.unit}`}
                habit={habit}
              />
            ))
          )}
        </section>

        <form
          onSubmit={(e) => void handleCreate(e)}
          className="flex flex-col gap-2 border-t border-sand pt-3"
          noValidate
        >
          <h3 className="text-sm font-medium text-forest">Habit Baru</h3>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-forest">Nama*</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={inputClass}
              placeholder="Nama habit"
              aria-label="Nama habit baru"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-forest">Target/minggu</span>
              <select
                value={targetPerWeek}
                onChange={(e) => setTargetPerWeek(e.target.value)}
                className={inputClass}
                aria-label="Target per minggu habit baru"
              >
                {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <option key={n} value={n}>
                    {n}x
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-forest">Waktu rutinitas</span>
              <select
                value={routineTime}
                onChange={(e) => setRoutineTime(e.target.value as RoutineTime)}
                className={inputClass}
                aria-label="Waktu rutinitas habit baru"
              >
                {ROUTINES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-forest">Target metrik</span>
              <input
                type="number"
                step="0.1"
                min="0"
                value={targetMetric}
                onChange={(e) => setTargetMetric(e.target.value)}
                className={inputClass}
                placeholder="(opsional)"
                aria-label="Target metrik habit baru"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-forest">Satuan</span>
              <input
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className={inputClass}
                placeholder="(opsional)"
                aria-label="Satuan habit baru"
              />
            </label>
          </div>
          <div className="flex justify-end">
            <Button type="submit" variant="primary" disabled={create.isPending || !name.trim()}>
              + Tambah habit
            </Button>
          </div>
        </form>

        <section className="flex flex-col gap-2 border-t border-sand pt-3" aria-label="Diarsipkan">
          <h3 className="text-sm font-medium text-forest">Diarsipkan</h3>
          {archived.length === 0 ? (
            <p className="text-sm text-forest-muted">Tidak ada habit diarsipkan.</p>
          ) : (
            archived.map((habit) => (
              <div key={habit.id} className="flex min-h-8 items-center gap-2">
                <span title={habit.name} className="min-w-0 flex-1 truncate text-sm text-forest">
                  {habit.name}
                </span>
                <Button
                  type="button"
                  variant="soft"
                  disabled={restore.isPending}
                  onClick={() =>
                    restore.mutate(habit.id, {
                      onSuccess: () => toast.success("Habit diaktifkan kembali"),
                      onError: () => toast.error("Gagal mengaktifkan habit"),
                    })
                  }
                >
                  Aktifkan kembali
                </Button>
              </div>
            ))
          )}
        </section>
      </div>
    </Dialog>
  );
}
