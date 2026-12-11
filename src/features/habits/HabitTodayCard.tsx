import { useState } from "react";
import { Settings2 } from "lucide-react";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { IconButton } from "../../components/ui/IconButton";
import { useToday } from "../../hooks/useToday";
import { routineBlock, sortByRoutine } from "../../lib/habitMath";
import type { LocalDate, RoutineTime } from "../../types/domain";
import { HabitManagerDialog } from "./HabitManagerDialog";
import { HabitRow } from "./HabitRow";
import { useHabitConsistency, useHabitsToday } from "./useHabits";

const ROUTINE_ORDER: readonly RoutineTime[] = ["Pagi", "Siang", "Malam"];

export interface HabitTodayCardProps {
  today?: LocalDate;
}

export function HabitTodayCard({ today: todayProp }: HabitTodayCardProps) {
  const hookToday = useToday();
  const today = todayProp ?? hookToday;
  const { data: habits } = useHabitsToday(today);
  const { data: consistency } = useHabitConsistency(today);
  const [managerOpen, setManagerOpen] = useState(false);

  const current = routineBlock(new Date());
  const sorted = habits ? sortByRoutine(habits, current) : [];
  const orderedBlocks: RoutineTime[] = [
    current,
    ...ROUTINE_ORDER.filter((b) => b !== current).sort(
      (a, b) =>
        (ROUTINE_ORDER.indexOf(a) - ROUTINE_ORDER.indexOf(current) + 3) % 3 -
        ((ROUTINE_ORDER.indexOf(b) - ROUTINE_ORDER.indexOf(current) + 3) % 3),
    ),
  ];

  return (
    <Card>
      <div className="mb-3 flex items-center gap-2">
        <p className="flex-1 text-xs tracking-wider uppercase text-forest-muted">HABIT HARI INI</p>
        <span title="Konsistensi 30 hari vs target mingguan">
          <Badge variant="category">
            {consistency !== null && consistency !== undefined ? `${consistency}%` : "—"}
          </Badge>
        </span>
        <IconButton aria-label="Kelola habit" onClick={() => setManagerOpen(true)}>
          <Settings2 size={18} aria-hidden />
        </IconButton>
      </div>

      {habits === undefined ? (
        <p className="text-sm text-forest-muted">Memuat habit…</p>
      ) : habits.length === 0 ? (
        <div className="flex flex-col items-start gap-2">
          <p className="text-sm text-forest-muted">Belum ada habit</p>
          <Button type="button" variant="soft" onClick={() => setManagerOpen(true)}>
            Tambah habit
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {orderedBlocks.map((block) => {
            const items = sorted.filter((h) => h.routineTime === block);
            if (items.length === 0) return null;
            return (
              <section key={block} aria-label={block}>
                <div className="mb-1 flex items-center gap-2">
                  <h3 className="text-xs font-medium tracking-wider uppercase text-forest-muted">
                    {block}
                  </h3>
                  {block === current ? <Badge variant="category">sekarang</Badge> : null}
                </div>
                <div className="flex flex-col">
                  {items.map((habit) => (
                    <HabitRow key={habit.id} habit={habit} today={today} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <HabitManagerDialog open={managerOpen} onOpenChange={setManagerOpen} />
    </Card>
  );
}
