import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Card } from "../../components/ui/Card";
import { SectionHeader } from "../../components/ui/SectionHeader";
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

function legendLabel(s: Series): string {
  if (/weekly/i.test(s.label)) return "Weekly";
  if (/5h|5\s*j/i.test(s.label)) return "5 Hours";
  return s.label;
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
  const gemini5h = drawable.find((s) => /^gemini/i.test(s.label) && is5h(s));
  const geminiWeekly = drawable.find((s) => /^gemini/i.test(s.label) && /weekly/i.test(s.label));
  const selected =
    gemini5h && geminiWeekly ? [geminiWeekly, gemini5h] : drawable.slice(0, 2);
  const used = new Set<string>();
  return selected.map((s, i) => {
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
  isError = false,
}: {
  snapshots: AgyQuotaSnapshot[];
  isLoading: boolean;
  isError?: boolean;
}) {
  const series = useMemo(() => buildSeries(snapshots), [snapshots]);
  const [axisWidth, setAxisWidth] = useState(0);
  const axisObserverRef = useRef<ResizeObserver | null>(null);

  const setAxisEl = useCallback((el: HTMLDivElement | null) => {
    axisObserverRef.current?.disconnect();
    if (!el) return;
    setAxisWidth(el.getBoundingClientRect().width);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width) setAxisWidth(width);
    });
    observer.observe(el);
    axisObserverRef.current = observer;
  }, []);

  useEffect(() => () => axisObserverRef.current?.disconnect(), []);
  let hasValidTime = false;
  for (const s of series) {
    for (const p of s.points) {
      if (!Number.isNaN(Date.parse(p.recordedAt))) {
        hasValidTime = true;
        break;
      }
    }
    if (hasValidTime) break;
  }

  let chart: React.ReactNode;
  if (isError && snapshots.length === 0) {
    chart = (
      <p className="flex flex-1 items-center justify-center text-center text-xs text-danger">
        Gagal memuat tren burn rate.
      </p>
    );
  } else if (isLoading && snapshots.length === 0) {
    chart = (
      <p className="flex flex-1 items-center justify-center text-center text-xs text-forest-muted">
        Memuat tren burn rate…
      </p>
    );
  } else if (snapshots.length < 2 || series.length === 0 || !hasValidTime) {
    chart = (
      <p className="flex flex-1 items-center justify-center px-2 text-center text-xs text-forest-muted">
        {EMPTY_MESSAGE}
      </p>
    );
  } else {
    let minT = Infinity;
    let maxT = -Infinity;
    for (const s of series) {
      for (const p of s.points) {
        const t = Date.parse(p.recordedAt);
        if (Number.isNaN(t)) continue;
        if (t < minT) minT = t;
        if (t > maxT) maxT = t;
      }
    }
    const span = maxT > minT ? maxT - minT : 1;
    const x = (iso: string) => {
      const t = Date.parse(iso);
      const ratio = Number.isNaN(t) ? 0 : (t - minT) / span;
      return PAD_X + ratio * (CHART_W - PAD_X * 2);
    };
    const y = (pct: number) =>
      CHART_H - 2 - (Math.max(0, Math.min(100, pct)) / 100) * (CHART_H - 2 - PAD_Y);

    const hourTicks: number[] = [];
    for (
      let t = Math.ceil(minT / 3_600_000) * 3_600_000;
      t <= maxT;
      t += 3_600_000
    ) {
      hourTicks.push(t);
    }
    const labelStepHours = span <= 24 * 3_600_000 ? 1 : span <= 72 * 3_600_000 ? 6 : 24;
    const dayFmt = new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short" });
    const hourLabel = (t: number, index: number): string | null => {
      if (index % labelStepHours !== 0) return null;
      if (labelStepHours >= 24) return dayFmt.format(new Date(t));
      const d = new Date(t);
      return `${String(d.getHours()).padStart(2, "0")}:00`;
    };

    chart = (
      <div className="flex min-h-[137px] flex-1 flex-col lg:min-h-0">
        <svg
          viewBox={`0 0 ${CHART_W} ${CHART_H}`}
          preserveAspectRatio="none"
          className="min-h-0 w-full flex-1"
          role="img"
          aria-label="Grafik burn rate Gemini"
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
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {hourTicks.map((t) => (
            <line
              key={t}
              x1={PAD_X + ((t - minT) / span) * (CHART_W - PAD_X * 2)}
              y1={PAD_Y}
              x2={PAD_X + ((t - minT) / span) * (CHART_W - PAD_X * 2)}
              y2={CHART_H - 2}
              stroke="var(--color-sand)"
              opacity={0.45}
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {series.map((s, si) => {
            const points = s.points.map((p) => `${x(p.recordedAt)},${y(p.remainingPct)}`).join(" ");
            const area = `${x(s.points[0].recordedAt)},${y(0)} ${points} ${x(s.points[s.points.length - 1].recordedAt)},${y(0)}`;
            return (
              <g key={s.key}>
                {si === 0 ? (
                  <polygon points={area} fill={s.color} opacity={0.18} className="chart-area-fade" />
                ) : null}
                <polyline
                  points={points}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                  pathLength={1}
                  className="chart-line-draw"
                />
              </g>
            );
          })}
        </svg>
        <div
          ref={setAxisEl}
          className="relative mt-0.5 h-[15px] text-[10px] text-forest-muted tabular-nums"
        >
          {hourTicks.map((t, i) => {
            const label = hourLabel(t, i);
            if (!label || axisWidth === 0) return null;
            const center =
              ((PAD_X + ((t - minT) / span) * (CHART_W - PAD_X * 2)) / CHART_W) * axisWidth;
            const halfWidth = label.length * 3;
            const plotLeft = (PAD_X / CHART_W) * axisWidth;
            const plotRight = ((CHART_W - PAD_X) / CHART_W) * axisWidth;
            if (center - halfWidth < plotLeft || center + halfWidth > plotRight) return null;
            return (
              <span
                key={t}
                className="absolute top-0 -translate-x-1/2 whitespace-nowrap"
                style={{ left: `${(center / axisWidth) * 100}%` }}
              >
                {label}
              </span>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <Card compact className="flex h-full min-h-0 flex-col gap-1.5 overflow-hidden">
      <SectionHeader
        className="flex-wrap"
        title={
          <span className="inline-flex min-w-0 items-baseline gap-1.5">
            <span className="shrink-0">Burn Rate</span>
            <span className="min-w-0 truncate font-sans text-[11px] font-normal text-forest-muted">
              · Gemini
            </span>
          </span>
        }
        right={
          series.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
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
                  <span className="truncate">{legendLabel(s)}</span>
                </span>
              ))}
            </div>
          ) : undefined
        }
      />
      {chart}
    </Card>
  );
}
