import { addDays, parseLocalDate } from "../../lib/dates";
import type { LocalDate } from "../../types/domain";
import { usePreviousReview } from "../review/useReview";

export interface TodayNoteCardProps {
  today: LocalDate;
}

export function TodayNoteCard({ today }: TodayNoteCardProps) {
  const { data, isPending } = usePreviousReview(today);
  const note = data?.adjustmentNote?.trim() ? data.adjustmentNote : null;

  const source = data
    ? data.reviewDate === addDays(today, -1)
      ? "dari review semalam"
      : `dari review ${new Intl.DateTimeFormat("id-ID", {
          weekday: "long",
          day: "numeric",
          month: "short",
        }).format(parseLocalDate(data.reviewDate))}`
    : null;

  return (
    <section className="bg-sand border border-sand-strong/40 rounded-[var(--radius-card)] p-4 flex flex-col gap-2">
      <p className="text-xs tracking-wider uppercase text-forest-muted">
        CATATAN HARI INI
      </p>
      {!isPending &&
        (note ? (
          <>
            <p className="text-md font-display text-forest">{note}</p>
            <p className="text-xs text-forest-muted">{source}</p>
          </>
        ) : (
          <p className="text-sm text-forest-muted">
            Belum ada catatan. Tulis penyesuaian saat Kalibrasi Malam.
          </p>
        ))}
    </section>
  );
}
