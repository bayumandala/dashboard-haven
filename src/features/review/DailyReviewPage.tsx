import { PanelSkeleton } from "../../components/ui/PanelSkeleton";
import { useState } from "react";
import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { SectionHeader } from "../../components/ui/SectionHeader";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { useToday } from "../../hooks/useToday";
import { formatLongId } from "../../lib/dates";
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

function ReviewTimelineCard({ review, index }: { review: DailyReview; index: number }) {
  return (
    <Card
      compact
      style={{ animationDelay: `${Math.min(index, 8) * 50}ms` }}
      className="task-row-in flex flex-col gap-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col">
          <span className="font-display text-sm font-semibold text-forest">
            {formatLongId(review.reviewDate)}
          </span>
          <time dateTime={review.reviewDate} className="text-xs text-forest-muted tabular-nums">
            {review.reviewDate}
          </time>
        </div>
        {review.closedAt ? <Badge variant="category">Selesai</Badge> : null}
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
        <h1 className="font-display text-xl font-bold text-forest">Tinjauan harian</h1>
        <p className="mr-auto text-sm text-forest-muted">{new Date(today + "T12:00:00").toLocaleDateString("id-ID", {dateStyle:"full"})}</p>
        <SegmentedControl
          aria-label="Rentang periode"
          size="sm"
          value={String(days) as `${RangeDays}`}
          options={RANGES.map((range) => ({
            value: String(range) as `${RangeDays}`,
            label: `${range} Hari`,
          }))}
          onValueChange={(next) => setDays(Number(next) as RangeDays)}
        />
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <aside className="order-1 xl:order-2 xl:sticky xl:top-[calc(var(--topbar-h)+12px)]" aria-label="Kalibrasi Hari Ini">
          <EveningCalibrationCard today={today} />
        </aside>

        <div className="order-2 flex flex-col gap-4 xl:order-1">
          <Card compact className="flex flex-col gap-3">
            <SectionHeader
              title="Ringkasan periode"
              right={<Badge variant="category">{days} Hari</Badge>}
            />
            {isPending ? (
              <PanelSkeleton shape="summary" label="Memuat ringkasan…"/>
            ) : isError ? (
              <p className="text-sm text-danger">Gagal memuat ringkasan periode.</p>
            ) : (
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {metrics.map((metric) => (
                  <div
                    key={metric.label}
                    className="flex flex-col gap-1 rounded-[var(--radius-control)] border border-sand/70 bg-sand/25 px-3 py-2"
                  >
                    <span className="text-xs font-medium text-forest-muted">{metric.label}</span>
                    <span className="font-display text-kpi font-bold leading-tight text-forest tabular-nums">
                      {metric.value}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <section aria-label="Riwayat refleksi" className="flex flex-col gap-3">
            <SectionHeader
              title="Riwayat refleksi"
              right={<Badge variant="category">{reviews.length} catatan</Badge>}
            />
            {isPending ? (
              <PanelSkeleton shape="summary" label="Memuat riwayat review…"/>
            ) : isError ? (
              <p className="text-sm text-danger">Gagal memuat riwayat review.</p>
            ) : reviews.length === 0 ? (
              <Card compact>
                <EmptyState
                  compact
                  title="Belum ada riwayat review"
                  description="Isi kalibrasi harian untuk mulai membangun arsip review pada periode ini."
                />
              </Card>
            ) : (
              reviews.map((review, i) => (
                <ReviewTimelineCard key={review.id} review={review} index={i} />
              ))
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

export default DailyReviewPage;
