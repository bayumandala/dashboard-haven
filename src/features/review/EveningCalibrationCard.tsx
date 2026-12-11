import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { DotRating } from "../../components/ui/DotRating";
import { useDebouncedCallback } from "../../hooks/useDebouncedCallback";
import { useToday } from "../../hooks/useToday";
import type { LocalDate } from "../../types/domain";
import { CloseDayDialog } from "./CloseDayDialog";
import { useTodayReview, useUpsertReview } from "./useReview";

export interface EveningCalibrationCardProps {
  today?: LocalDate;
}

function formatTimeHHmm(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function EveningCalibrationCard({ today: todayProp }: EveningCalibrationCardProps) {
  const hookToday = useToday();
  const today = todayProp ?? hookToday;
  const { data: review } = useTodayReview(today);
  const upsert = useUpsertReview(today);
  const [win, setWin] = useState("");
  const [showSaved, setShowSaved] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const dirtyRef = useRef(false);
  const winRef = useRef("");

  useEffect(() => {
    dirtyRef.current = false;
  }, [today]);

  useEffect(() => {
    if (!dirtyRef.current) {
      const next = review?.dailyWin ?? "";
      setWin(next);
      winRef.current = next;
    }
  }, [review?.dailyWin, today]);

  async function saveWin(value: string): Promise<void> {
    try {
      await upsert.mutateAsync({ dailyWin: value });
      if (winRef.current === value) setShowSaved(true);
    } catch {
      if (winRef.current === value) setShowSaved(false);
    }
  }

  const saveWinDebounced = useDebouncedCallback((value: string) => {
    void saveWin(value);
  }, 600);

  const closedAt = review?.closedAt ?? null;

  return (
    <Card>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-xs tracking-wider uppercase text-forest-muted">KALIBRASI MALAM</h2>
        {showSaved ? <span className="text-xs text-forest-muted">Tersimpan</span> : null}
      </div>

      <div className="flex flex-col gap-1">
        <DotRating
          label="Energi"
          value={review?.energyScore ?? null}
          onChange={(v) => upsert.mutate({ energyScore: v })}
        />
        <DotRating
          label="Fokus"
          value={review?.focusScore ?? null}
          onChange={(v) => upsert.mutate({ focusScore: v })}
        />
      </div>

      <label className="mt-3 flex flex-col gap-1">
        <span className="sr-only">1 kemenangan hari ini</span>
        <input
          value={win}
          maxLength={200}
          onChange={(e) => {
            const value = e.target.value;
            setWin(value);
            winRef.current = value;
            dirtyRef.current = true;
            setShowSaved(false);
            saveWinDebounced(value);
          }}
          onBlur={() => {
            saveWinDebounced.flush();
            dirtyRef.current = false;
          }}
          placeholder="1 kemenangan hari ini…"
          aria-label="1 kemenangan hari ini"
          className="h-9 w-full rounded-[var(--radius-control)] border border-sand bg-cream px-3 text-sm text-forest placeholder:text-forest-muted/60"
        />
      </label>

      {closedAt ? (
        <p className="mt-3 text-sm text-forest-muted">
          Hari ditutup pukul {formatTimeHHmm(closedAt)}
        </p>
      ) : null}

      <Button
        type="button"
        variant={closedAt ? "soft" : "primary"}
        className="mt-3 w-full"
        onClick={() => setDialogOpen(true)}
      >
        {closedAt ? "Tutup Ulang Hari" : "Selesaikan Hari"}
      </Button>

      <CloseDayDialog open={dialogOpen} onOpenChange={setDialogOpen} today={today} />
    </Card>
  );
}
