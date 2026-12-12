import { useEffect, useRef, useState } from "react";
import { useDebouncedCallback } from "../../hooks/useDebouncedCallback";
import type { LocalDate } from "../../types/domain";
import { useTodayReview, useUpsertReview } from "../review/useReview";

export interface TodayNoteCardProps {
  today: LocalDate;
}

export function TodayNoteCard({ today }: TodayNoteCardProps) {
  const { data: review, isPending, isError } = useTodayReview(today);
  const upsert = useUpsertReview(today);
  const [target, setTarget] = useState("");
  const [saveError, setSaveError] = useState(false);
  const dirtyRef = useRef(false);
  const targetRef = useRef("");

  useEffect(() => {
    dirtyRef.current = false;
  }, [today]);

  useEffect(() => {
    if (!dirtyRef.current) {
      const next = review?.adjustmentNote ?? "";
      setTarget(next);
      targetRef.current = next;
    }
  }, [review?.adjustmentNote, today]);

  async function saveTarget(value: string): Promise<void> {
    try {
      await upsert.mutateAsync({ adjustmentNote: value });
      if (targetRef.current === value) {
        setSaveError(false);
      }
    } catch {
      if (targetRef.current === value) {
        setSaveError(true);
      }
    }
  }

  const saveTargetDebounced = useDebouncedCallback((value: string) => {
    void saveTarget(value);
  }, 600);

  return (
    <section className="flex h-[156px] shrink-0 flex-col gap-2 rounded-[var(--radius-card)] border border-sand-strong/40 bg-sand p-3 shadow-[var(--shadow-card)]">
      <h2 className="shrink-0 font-display text-[23px] leading-tight font-bold text-forest">
        Target Hari Ini!!!
      </h2>
      {isPending ? (
        <p className="text-sm text-forest-muted">Memuat target...</p>
      ) : isError ? (
        <p className="text-sm text-danger">Gagal memuat target hari ini.</p>
      ) : (
        <label className="flex min-h-0 flex-1 flex-col gap-1">
          <span className="sr-only">1 target utama hari ini yang wajib dicapai</span>
          <textarea
            value={target}
            maxLength={200}
            onChange={(e) => {
              const value = e.target.value;
              setTarget(value);
              targetRef.current = value;
              dirtyRef.current = true;
              setSaveError(false);
              saveTargetDebounced(value);
            }}
            onBlur={() => {
              saveTargetDebounced.flush();
              dirtyRef.current = false;
            }}
            placeholder="1 target utama hari ini yang wajib dicapai…"
            style={{ outline: "none" }}
            className="min-h-0 w-full flex-1 resize-none rounded-[var(--radius-control)] border border-[var(--color-control-border)]/50 bg-cream/70 px-3 py-2 font-sans text-[21px] leading-snug font-normal text-forest placeholder:text-[15px] placeholder:font-normal placeholder:text-forest-muted"
          />
          <div className="expand-grid shrink-0" data-open={saveError} inert={!saveError}>
            <div>
              <p role="alert" className="text-xs text-danger">
                Gagal menyimpan target hari ini.
              </p>
            </div>
          </div>
        </label>
      )}
    </section>
  );
}
