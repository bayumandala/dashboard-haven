import { Card } from "../../components/ui/Card";
import type { AgyQuotaSnapshot } from "../../db/repos/agentRepo";

const CHART_W = 420;
const CHART_H = 120;
const PAD_X = 8;
const PAD_Y = 8;
const SERIES_COLORS = ["var(--color-sage-strong)", "var(--color-warn-strong)"] as const;
const EMPTY_MESSAGE =
  "Menunggu minimal 2 snapshot kuota untuk menampilkan tren burn rate.";

interface Series {
  key: string;
  label: string;
  points: AgyQuotaSnapshot[];
  color: string;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function buildSeries(snapshots: AgyQuotaSnapshot[]): Series[] {
  const groups = new Map<string, Series>();
  for (const snap of snapshots) {
    const key = `${snap.modelGroup}|${snap.windowLabel}`;
    const existing = groups.get(key);
    if (existing) {
      existing.points.push(snap);
    } else {
      groups.set(key, {
        key,
        label: `${snap.modelGroup} - ${snap.windowLabel}`,
        points: [snap],
        color: "",
      });
    }
  }
  const all = [...groups.values()];
  for (const s of all) {
    s.points.sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
  }
  const is5h = (s: Series) => /5h|5\s*j/i.test(s.label);
  const drawable = all
    .filter((s) => s.points.length >= 2)
    .sort((a, b) => Number(is5h(b)) - Number(is5h(a)));
  const used = new Set<string>();
  return drawable.slice(0, 2).map((s, i) => {
    const preferred = /^gemini/i.test(s.label)
      ? SERIES_COLORS[0]
      : /^claude/i.test(s.label)
        ? SERIES_COLORS[1]
        : (SERIES_COLORS[i] ?? SERIES_COLORS[0]);
    const color = used.has(preferred) ? (SERIES_COLORS.find((c) => !used.has(c)) ?? preferred) : preferred;
    used.add(color);
    return { ...s, color };
  });
}

export function AgyBurnRateChart({
  snapshots,
  isLoading,
}: {
  snapshots: AgyQuotaSnapshot[];
  isLoading: boolean;
}) {
  const series = buildSeries(snapshots);

  let chart: React.ReactNode;
  if (isLoading && snapshots.length === 0) {
    chart = (
      <p className="flex flex-1 items-center justify-center text-center text-xs text-forest-muted">
        Memuat tren burn rate…
      </p>
    );
  } else if (snapshots.length < 2 || series.length === 0) {
    chart = (
      <p className="flex flex-1 items-center justify-center px-2 text-center text-xs text-forest-muted">
        {EMPTY_MESSAGE}
      </p>
    );
  } else {
    const times = series.flatMap((s) => s.points.map((p) => Date.parse(p.recordedAt)));
    const minT = Math.min(...times.filter((t) => !Number.isNaN(t)));
    const maxT = Math.max(...times.filter((t) => !Number.isNaN(t)));
    const span = maxT > minT ? maxT - minT : 1;
    const x = (iso: string) => {
      const t = Date.parse(iso);
      const ratio = Number.isNaN(t) ? 0 : (t - minT) / span;
      return PAD_X + ratio * (CHART_W - PAD_X * 2);
    };
    const y = (pct: number) =>
      CHART_H - PAD_Y - (Math.max(0, Math.min(100, pct)) / 100) * (CHART_H - PAD_Y * 2);

    chart = (
      <div className="min-h-0 flex-1">
        <svg
          viewBox={`0 0 ${CHART_W} ${CHART_H}`}
          preserveAspectRatio="none"
          className="h-full w-full"
          role="img"
          aria-label="Grafik burn rate kuota AGY"
        >
          {[0, 50, 100].map((pct) => (
            <line
              key={pct}
              x1={PAD_X}
              y1={y(pct)}
              x2={CHART_W - PAD_X}
              y2={y(pct)}
              stroke="var(--color-sand)"
              strokeDasharray={pct === 50 ? "4 4" : undefined}
              strokeWidth={1}
            />
          ))}
          {series.map((s, si) => {
            const points = s.points.map((p) => `${x(p.recordedAt)},${y(p.remainingPct)}`).join(" ");
            const area = `${x(s.points[0].recordedAt)},${y(0)} ${points} ${x(s.points[s.points.length - 1].recordedAt)},${y(0)}`;
            return (
              <g key={s.key}>
                {si === 0 ? <polygon points={area} fill={s.color} opacity={0.18} /> : null}
                <polyline points={points} fill="none" stroke={s.color} strokeWidth={2} />
                {s.points.map((p) => (
                  <circle
                    key={p.id}
                    cx={x(p.recordedAt)}
                    cy={y(p.remainingPct)}
                    r={3}
                    fill={s.color}
                  >
                    <title>{`${s.label} · ${formatTime(p.recordedAt)} · ${p.remainingPct}%`}</title>
                  </circle>
                ))}
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  return (
    <Card compact className="flex h-full min-h-0 flex-col gap-1.5 overflow-hidden">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display truncate text-sm font-semibold text-forest">
          Burn Rate AGY
        </h3>
        {series.length > 0 ? (
          <div className="flex shrink-0 items-center gap-2">
            {series.map((s) => (
              <span
                key={s.key}
                className="inline-flex items-center gap-1 text-[10px] text-forest-muted"
              >
                <span
                  aria-hidden
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: s.color }}
                />
                <span className="truncate">{s.label}</span>
              </span>
            ))}
          </div>
        ) : null}
      </div>
      {chart}
    </Card>
  );
}

export default AgyBurnRateChart;
