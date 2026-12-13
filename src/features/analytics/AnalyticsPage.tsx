import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { SectionHeader } from "../../components/ui/SectionHeader";
import { useToday } from "../../hooks/useToday";
import type { HabitConsistencyPoint, ScoreLevelCorrelation } from "../../lib/analyticsMath";
import { useAnalytics } from "./useAnalytics";

const CHART_W = 600;
const CHART_H = 180;
const PAD = 28;

function formatHours(minutes: number): string {
  return `${(minutes / 60).toFixed(1)} jam`;
}

function formatScore(value: number | null): string {
  return value === null ? "—" : value.toFixed(1).replace(".", ",");
}

function formatPct(value: number | null): string {
  return value === null ? "—" : `${value}%`;
}

function HabitTrendChart({ series }: { series: HabitConsistencyPoint[] }) {
  const values = series.filter((point) => point.pct !== null);
  if (values.length === 0) {
    return (
      <EmptyState
        compact
        title="Belum ada data habit"
        description="Konsistensi akan muncul setelah habit dan catatan harian tercatat."
      />
    );
  }
  const n = series.length;
  const x = (i: number): number =>
    n === 1 ? CHART_W / 2 : PAD + (i * (CHART_W - PAD * 2)) / (n - 1);
  const y = (pct: number): number => CHART_H - PAD - (pct / 100) * (CHART_H - PAD * 2);
  const points = series
    .map((point, i) => (point.pct === null ? null : `${x(i)},${y(point.pct)}`))
    .filter((p): p is string => p !== null)
    .join(" ");
  const area =
    points === ""
      ? ""
      : `${x(0)},${CHART_H - PAD} ${points} ${x(n - 1)},${CHART_H - PAD}`;

  return (
    <svg
      viewBox={`0 0 ${CHART_W} ${CHART_H}`}
      className="h-auto w-full"
      role="img"
      aria-label="Grafik tren konsistensi habit 30 hari terakhir"
    >
      <line x1={PAD} y1={y(0)} x2={CHART_W - PAD} y2={y(0)} stroke="var(--color-sand)" />
      <line x1={PAD} y1={y(50)} x2={CHART_W - PAD} y2={y(50)} stroke="var(--color-sand)" strokeDasharray="4 4" />
      <line x1={PAD} y1={y(100)} x2={CHART_W - PAD} y2={y(100)} stroke="var(--color-sand)" strokeDasharray="4 4" />
      {area ? (
        <polygon points={area} fill="var(--color-sage-soft)" opacity={0.45} className="chart-area-fade" />
      ) : null}
      {points ? (
        <polyline
          points={points}
          fill="none"
          stroke="var(--color-sage-strong)"
          strokeWidth={2.5}
          pathLength={1}
          className="chart-line-draw"
        />
      ) : null}
      {series.map((point, i) =>
        point.pct === null ? null : (
          <circle
            key={point.date}
            cx={x(i)}
            cy={y(point.pct)}
            r={3}
            fill="var(--color-sage-strong)"
            className="chart-area-fade"
          >
            <title>{`${point.date}: ${point.completed}/${point.total} habit (${point.pct}%)`}</title>
          </circle>
        ),
      )}
      <text x={PAD} y={CHART_H - 6} fontSize={11} fill="var(--color-forest-muted)">
        {series[0]?.date.slice(5)}
      </text>
      <text x={CHART_W - PAD} y={CHART_H - 6} fontSize={11} textAnchor="end" fill="var(--color-forest-muted)">
        {series[n - 1]?.date.slice(5)}
      </text>
    </svg>
  );
}

function CorrelationBars({
  byEnergy,
  byFocus,
}: {
  byEnergy: ScoreLevelCorrelation[];
  byFocus: ScoreLevelCorrelation[];
}) {
  const hasData =
    byEnergy.some((g) => g.avgMitPct !== null) || byFocus.some((g) => g.avgMitPct !== null);
  if (!hasData) {
    return (
      <EmptyState
        compact
        title="Belum ada korelasi yang bisa dihitung"
        description="Catat skor energi/fokus dan selesaikan MIT untuk melihat pola di sini."
      />
    );
  }
  const baseline = CHART_H - 32;
  const maxH = CHART_H - 64;
  const slotW = (CHART_W - PAD * 2) / 10;
  const groups = [
    { label: "Energi", items: byEnergy, color: "var(--color-sage-strong)" },
    { label: "Fokus", items: byFocus, color: "var(--color-warn-strong)" },
  ];

  return (
    <svg
      viewBox={`0 0 ${CHART_W} ${CHART_H}`}
      className="h-auto w-full"
      role="img"
      aria-label="Grafik batang korelasi skor energi dan fokus terhadap penyelesaian MIT"
    >
      <line x1={PAD} y1={baseline} x2={CHART_W - PAD} y2={baseline} stroke="var(--color-sand)" />
      {groups.map((group, gi) =>
        group.items.map((item, i) => {
          const idx = gi * 5 + i;
          const barW = slotW * 0.62;
          const bx = PAD + idx * slotW + (slotW - barW) / 2;
          const h = item.avgMitPct === null ? 0 : (item.avgMitPct / 100) * maxH;
          const by = baseline - h;
          return (
            <g key={`${group.label}-${item.score}`}>
              <rect
                x={bx}
                y={by}
                width={barW}
                height={h}
                rx={3}
                fill={group.color}
                className="chart-bar-grow"
                style={{ animationDelay: `${idx * 35}ms` }}
              >
                <title>{`${group.label} ${item.score}: ${formatPct(item.avgMitPct)} dari ${item.days} hari`}</title>
              </rect>
              <text x={bx + barW / 2} y={baseline + 14} fontSize={11} textAnchor="middle" fill="var(--color-forest-muted)">
                {`${group.label[0]}${item.score}`}
              </text>
              <text x={bx + barW / 2} y={Math.max(by - 4, 12)} fontSize={11} textAnchor="middle" fill="var(--color-forest)">
                {formatPct(item.avgMitPct)}
              </text>
            </g>
          );
        }),
      )}
    </svg>
  );
}

export function AnalyticsPage() {
  const today = useToday();
  const { data, isPending, isError } = useAnalytics(today);

  const kpis = [
    { label: "Konsistensi Habit", value: formatPct(data?.habitConsistency30 ?? null) },
    { label: "% MIT Selesai", value: formatPct(data?.mitPct30 ?? null) },
    {
      label: "Total Jam Fokus",
      value: formatHours(data?.totalFocusMinutes30 ?? 0),
    },
    {
      label: "Rata-rata Energi/Fokus",
      value: `${formatScore(data?.avgEnergy ?? null)} / ${formatScore(data?.avgFocus ?? null)}`,
    },
  ];

  const weekly = data?.correlation.weekly;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-xl font-bold text-forest">Analytics</h1>
        <Badge variant="category">30 Hari Terakhir</Badge>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Indikator kunci 30 hari">
        {kpis.map((kpi, i) => (
          <Card
            key={kpi.label}
            compact
            style={{ animationDelay: `${i * 55}ms` }}
            className="task-row-in flex flex-col gap-1"
          >
            <span className="text-xs font-medium text-forest-muted">{kpi.label}</span>
            <span className="font-display text-kpi font-bold leading-tight text-forest tabular-nums">
              {kpi.value}
            </span>
          </Card>
        ))}
      </div>

      {isPending ? (
        <Card compact>
          <p className="text-sm text-forest-muted">Memuat analytics…</p>
        </Card>
      ) : isError || !data ? (
        <Card compact>
          <p className="text-sm text-danger">Gagal memuat analytics.</p>
        </Card>
      ) : data.isEmpty ? (
        <Card compact>
          <EmptyState
            title="Belum ada data untuk dianalisis"
            description="Selesaikan MIT, catat habit, mulai sesi fokus, dan isi review harian. Tren 30 hari akan muncul di sini."
          />
        </Card>
      ) : (
        <>
          <Card compact className="flex flex-col gap-3">
            <SectionHeader title="Tren Konsistensi Habit 30 Hari" />
            <div className="drift-fade">
              <HabitTrendChart series={data.habitSeries} />
            </div>
          </Card>

          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            <Card compact className="flex flex-col gap-3">
              <SectionHeader title="Korelasi Energi & Fokus vs Penyelesaian MIT" />
              <div className="drift-fade">
                <CorrelationBars byEnergy={data.correlation.byEnergy} byFocus={data.correlation.byFocus} />
              </div>
              <p className="text-xs text-forest-muted">
                E = Energi, F = Fokus. Angka di atas batang adalah rata-rata penyelesaian MIT
                harian pada hari dengan skor tersebut.
              </p>
            </Card>

            <Card compact className="flex flex-col gap-3" aria-label="Laporan mingguan">
              <SectionHeader
                title="Laporan Mingguan"
                right={<Badge variant="category">7 Hari</Badge>}
              />
              {weekly ? (
                <dl className="flex flex-col divide-y divide-sand/60 text-sm text-forest">
                  <div className="flex justify-between gap-2 py-1.5 first:pt-0 last:pb-0">
                    <dt className="text-forest-muted">Periode</dt>
                    <dd className="tabular-nums">
                      {weekly.from ?? "—"} – {weekly.to ?? "—"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2 py-1.5">
                    <dt className="text-forest-muted">MIT selesai</dt>
                    <dd className="font-medium tabular-nums">
                      {weekly.doneMit}/{weekly.totalMit} ({formatPct(weekly.mitPct)})
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2 py-1.5">
                    <dt className="text-forest-muted">Durasi fokus</dt>
                    <dd className="font-medium tabular-nums">{formatHours(data.weeklyFocusMinutes)}</dd>
                  </div>
                  <div className="flex justify-between gap-2 py-1.5">
                    <dt className="text-forest-muted">Rata-rata energi</dt>
                    <dd className="font-medium tabular-nums">{formatScore(weekly.avgEnergy)}/5</dd>
                  </div>
                  <div className="flex justify-between gap-2 py-1.5">
                    <dt className="text-forest-muted">Rata-rata fokus</dt>
                    <dd className="font-medium tabular-nums">{formatScore(weekly.avgFocus)}/5</dd>
                  </div>
                  <div className="flex justify-between gap-2 py-1.5 last:pb-0">
                    <dt className="text-forest-muted">Hari review tercatat</dt>
                    <dd className="font-medium tabular-nums">{weekly.reviewDays}</dd>
                  </div>
                </dl>
              ) : (
                <p className="text-sm text-forest-muted">Belum ada data mingguan.</p>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

export default AnalyticsPage;
