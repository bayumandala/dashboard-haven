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
  const { data: review, isPending, isError } = useTodayReview(today);
  const upsert = useUpsertReview(today);
  const [win, setWin] = useState("");
  const [showSaved, setShowSaved] = useState(false);
  const [saveError, setSaveError] = useState(false);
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
      if (winRef.current === value) {
        setShowSaved(true);
        setSaveError(false);
      }
    } catch {
      if (winRef.current === value) {
        setShowSaved(false);
        setSaveError(true);
      }
    }
  }

  const saveWinDebounced = useDebouncedCallback((value: string) => {
    void saveWin(value);
  }, 600);

  const closedAt = review?.closedAt ?? null;

  return (
    <Card compact>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-display text-sm font-semibold text-forest">Kalibrasi Malam</h2>
        {showSaved ? (
          <span role="status" aria-live="polite" className="text-xs text-forest-muted">
            Tersimpan
          </span>
        ) : null}
      </div>

      {isPending ? (
        <p className="text-sm text-forest-muted">Memuat kalibrasi...</p>
      ) : isError ? (
        <p className="text-sm text-danger">Gagal memuat data kalibrasi malam.</p>
      ) : (
        <>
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
            <span className="text-xs font-medium text-forest-muted">Kemenangan hari ini</span>
            <input
              value={win}
              maxLength={200}
              onChange={(e) => {
                const value = e.target.value;
                setWin(value);
                winRef.current = value;
                dirtyRef.current = true;
                setShowSaved(false);
                setSaveError(false);
                saveWinDebounced(value);
              }}
              onBlur={() => {
                saveWinDebounced.flush();
                dirtyRef.current = false;
              }}
              placeholder="1 kemenangan hari ini…"
              style={{ outline: "none" }}
              className="h-11 sm:h-9 w-full rounded-[var(--radius-control)] border border-[var(--color-control-border)] bg-cream px-3 text-sm text-forest placeholder:text-forest-muted"
            />
          </label>
          {saveError ? (
            <p role="alert" className="mt-1 text-xs text-danger">
              Gagal menyimpan kemenangan hari ini.
            </p>
          ) : null}

          {closedAt ? (
            <p className="mt-3 text-xs font-medium text-forest-muted">
              Hari ditutup pukul {formatTimeHHmm(closedAt)}
            </p>
          ) : null}

          <Button
            type="button"
            variant="primary"
            className="mt-3 w-full bg-[#646E7A] text-[#F7F5F0] hover:bg-[#646E7A]/90 active:bg-[#646E7A]/80"
            onClick={() => setDialogOpen(true)}
          >
            {closedAt ? "Tutup Ulang Hari" : "Selesaikan Hari"}
          </Button>
        </>
      )}

      <CloseDayDialog open={dialogOpen} onOpenChange={setDialogOpen} today={today} />
    </Card>
  );
}
