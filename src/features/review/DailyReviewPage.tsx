import { useState } from "react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { useToday } from "../../hooks/useToday";
import { formatLongId } from "../../lib/dates";
import { cn } from "../../lib/cn";
import type { DailyReview } from "../../types/domain";
import { EveningCalibrationCard } from "./EveningCalibrationCard";
import { useReviewsHistory } from "./useReview";

const RANGES = [7, 30, 90] as const;
type RangeDays = (typeof RANGES)[number];

function formatAvg(value: number | null): string {
  return value === null ? "—" : value.toFixed(1);
}

function scoreLabel(value: number | null): string {
  return value === null ? "—/5" : `${value}/5`;
}

function ReviewTimelineCard({ review }: { review: DailyReview }) {
  return (
    <Card compact className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col">
          <span className="text-sm font-semibold text-forest">
            {formatLongId(review.reviewDate)}
          </span>
          <time dateTime={review.reviewDate} className="text-xs text-forest-muted tabular-nums">
            {review.reviewDate}
          </time>
        </div>
        {review.closedAt ? (
          <span className="rounded-full bg-sage-soft px-2 py-0.5 text-xs font-medium text-forest">
            Selesai
          </span>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-forest">
        <span>
          Energi:{" "}
          <span className="font-medium tabular-nums">{scoreLabel(review.energyScore)}</span>
        </span>
        <span>
          Fokus:{" "}
          <span className="font-medium tabular-nums">{scoreLabel(review.focusScore)}</span>
        </span>
      </div>

      {review.dailyWin ? (
        <p className="text-sm text-forest">
          <span className="font-medium text-forest-muted">Kemenangan: </span>
          {review.dailyWin}
        </p>
      ) : null}
      {review.adjustmentNote ? (
        <p className="text-sm text-forest">
          <span className="font-medium text-forest-muted">Catatan penyesuaian: </span>
          {review.adjustmentNote}
        </p>
      ) : null}
    </Card>
  );
}

export function DailyReviewPage() {
  const today = useToday();
  const [days, setDays] = useState<RangeDays>(7);
  const { data, isPending, isError } = useReviewsHistory(days);
  const reviews = data?.reviews ?? [];
  const summary = data?.summary;

  const metrics = [
    { label: "Rata-rata Energi", value: formatAvg(summary?.avgEnergyScore ?? null) },
    { label: "Rata-rata Fokus", value: formatAvg(summary?.avgFocusScore ?? null) },
    { label: "Hari Terselesaikan", value: String(summary?.closedDays ?? 0) },
    { label: "Total Kemenangan Tercatat", value: String(summary?.totalWins ?? 0) },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-xl font-semibold text-forest">Daily Review</h1>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Rentang periode">
          {RANGES.map((range) => (
            <Button
              key={range}
              type="button"
              variant={range === days ? "primary" : "soft"}
              aria-pressed={range === days}
              onClick={() => setDays(range)}
              className={cn(range !== days && "opacity-70")}
            >
              {range} Hari
            </Button>
          ))}
        </div>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <aside className="order-1 xl:order-2 xl:sticky xl:top-4" aria-label="Kalibrasi Hari Ini">
          <EveningCalibrationCard today={today} />
        </aside>

        <div className="order-2 flex flex-col gap-4 xl:order-1">
          <Card compact className="flex flex-col gap-3">
            <h2 className="font-display text-sm font-semibold text-forest">Ringkasan Periode</h2>
            {isPending ? (
              <p className="text-sm text-forest-muted">Memuat ringkasan…</p>
            ) : isError ? (
              <p className="text-sm text-danger">Gagal memuat ringkasan periode.</p>
            ) : (
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {metrics.map((metric) => (
                  <div key={metric.label} className="flex flex-col gap-1">
                    <span className="text-xs font-medium text-forest-muted">{metric.label}</span>
                    <span className="text-xl font-semibold text-forest tabular-nums">
                      {metric.value}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <section aria-label="Lini Masa Arsip" className="flex flex-col gap-3">
            <h2 className="font-display text-sm font-semibold text-forest">Lini Masa Arsip</h2>
            {isPending ? (
              <p className="text-sm text-forest-muted">Memuat riwayat review…</p>
            ) : isError ? (
              <p className="text-sm text-danger">Gagal memuat riwayat review.</p>
            ) : reviews.length === 0 ? (
              <Card compact>
                <p className="text-sm text-forest-muted">
                  Belum ada riwayat review pada periode ini.
                </p>
              </Card>
            ) : (
              reviews.map((review) => <ReviewTimelineCard key={review.id} review={review} />)
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

export default DailyReviewPage;
