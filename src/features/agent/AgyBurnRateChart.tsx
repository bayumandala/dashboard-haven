import { PanelSkeleton } from "../../components/ui/PanelSkeleton";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Card } from "../../components/ui/Card";
import { SectionHeader } from "../../components/ui/SectionHeader";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/Tooltip";
import type { AgyQuotaSnapshot } from "../../db/repos/agentRepo";

const CHART_W = 420;
const CHART_H = 120;
const PAD_X = 8;
const PAD_Y = 8;
const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;
const RESET_CLUSTER_TOLERANCE_MS = 12 * 3_600_000;
const SERIES_COLORS = ["var(--color-sage-strong)", "var(--color-forest)"] as const;
const EMPTY_MESSAGE =
  "Menunggu snapshot kuota untuk menampilkan tren burn rate.";

export interface WeeklyBurnPeriod {
  key: string;
  startMs: number;
  endMs: number;
  points: AgyQuotaSnapshot[];
}

interface PrimarySeries {
  label: string;
  color: string;
  points: AgyQuotaSnapshot[];
}

const dayMonthFmt = new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short" });
const dayOnlyFmt = new Intl.DateTimeFormat("id-ID", { day: "2-digit" });

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatRangeShort(startMs: number, endMs: number): string {
  const start = new Date(startMs);
  const end = new Date(endMs);
  if (
    start.getFullYear() === end.getFullYear() &&
    start.getMonth() === end.getMonth()
  ) {
    return `${dayOnlyFmt.format(start)}–${dayMonthFmt.format(end)}`;
  }
  return `${dayMonthFmt.format(start)}–${dayMonthFmt.format(end)}`;
}

function formatRangeFull(startMs: number, endMs: number): string {
  const fmt = (ms: number) => {
    const d = new Date(ms);
    return `${dayMonthFmt.format(d)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  };
  return `${fmt(startMs)} – ${fmt(endMs)}`;
}

function localWeekBounds(ms: number): { startMs: number; endMs: number } {
  const d = new Date(ms);
  const day = d.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diffToMonday);
  const startMs = start.getTime();
  return { startMs, endMs: startMs + WEEK_MS };
}

function selectPrimarySeries(snapshots: AgyQuotaSnapshot[]): PrimarySeries | null {
  const groups = new Map<string, { label: string; points: AgyQuotaSnapshot[] }>();
  for (const snap of snapshots) {
    const key = `${snap.modelGroup}|${snap.windowLabel}`;
    const existing = groups.get(key);
    if (existing) {
      existing.points.push(snap);
    } else {
      groups.set(key, {
        label: `${snap.modelGroup} - ${snap.windowLabel}`,
        points: [snap],
      });
    }
  }

  const is5h = (label: string) => /5h|5\s*j/i.test(label);
  const candidates = [...groups.values()].filter((g) => !is5h(g.label));
  const selected =
    candidates.find((g) => /^gemini/i.test(g.label) && /weekly/i.test(g.label)) ??
    candidates[0];
  if (!selected) return null;

  const validPoints = selected.points
    .filter((p) => !Number.isNaN(Date.parse(p.recordedAt)))
    .sort((a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt));
  if (validPoints.length === 0) return null;

  const color = /^gemini/i.test(selected.label)
    ? SERIES_COLORS[0]
    : /^claude/i.test(selected.label)
      ? SERIES_COLORS[1]
      : SERIES_COLORS[0];

  return { label: selected.label, color, points: validPoints };
}

export function buildWeeklyPeriods(snapshots: AgyQuotaSnapshot[]): WeeklyBurnPeriod[] {
  const primary = selectPrimarySeries(snapshots);
  if (!primary) return [];

  const periods: WeeklyBurnPeriod[] = [];
  const unanchored: AgyQuotaSnapshot[] = [];

  for (const point of primary.points) {
    const resetMs = point.resetAt ? Date.parse(point.resetAt) : Number.NaN;
    if (Number.isNaN(resetMs)) {
      unanchored.push(point);
      continue;
    }

    const match = periods.find(
      (p) => Math.abs(p.endMs - resetMs) <= RESET_CLUSTER_TOLERANCE_MS,
    );
    if (match) {
      match.points.push(point);
      match.endMs = resetMs;
      match.startMs = resetMs - WEEK_MS;
    } else {
      periods.push({
        key: new Date(resetMs).toISOString(),
        startMs: resetMs - WEEK_MS,
        endMs: resetMs,
        points: [point],
      });
    }
  }

  for (const point of unanchored) {
    const recordedMs = Date.parse(point.recordedAt);
    const containing = periods.find(
      (p) => recordedMs >= p.startMs && recordedMs <= p.endMs,
    );
    if (containing) {
      containing.points.push(point);
      continue;
    }

    const bounds = localWeekBounds(recordedMs);
    const key = `cal-${new Date(bounds.startMs).toISOString()}`;
    const existing = periods.find((p) => p.key === key);
    if (existing) {
      existing.points.push(point);
    } else {
      periods.push({
        key,
        startMs: bounds.startMs,
        endMs: bounds.endMs,
        points: [point],
      });
    }
  }

  periods.sort((a, b) => a.endMs - b.endMs);
  for (const period of periods) {
    period.points.sort((a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt));
  }
  return periods;
}

function buildDailyTicks(minT: number, maxT: number): number[] {
  const startDate = new Date(minT);
  const firstMidnight = new Date(
    startDate.getFullYear(),
    startDate.getMonth(),
    startDate.getDate() + 1,
  ).getTime();

  const ticks: number[] = [];
  for (let t = firstMidnight; t < maxT; t += DAY_MS) {
    ticks.push(t);
  }
  return ticks;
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
  const primaryColor = useMemo(
    () => selectPrimarySeries(snapshots)?.color ?? SERIES_COLORS[0],
    [snapshots],
  );
  const periods = useMemo(() => buildWeeklyPeriods(snapshots), [snapshots]);
  const [selectedPeriodKey, setSelectedPeriodKey] = useState<string | null>(null);
  const [axisWidth, setAxisWidth] = useState(0);
  const axisObserverRef = useRef<ResizeObserver | null>(null);

  const activeIndex = useMemo(() => {
    if (periods.length === 0) return -1;
    if (selectedPeriodKey) {
      const idx = periods.findIndex((p) => p.key === selectedPeriodKey);
      if (idx !== -1) return idx;
    }
    return periods.length - 1;
  }, [periods, selectedPeriodKey]);

  const activePeriod = activeIndex >= 0 ? periods[activeIndex] : null;
  const lastReading = activePeriod?.points[activePeriod.points.length - 1];
  const canPrev = activeIndex > 0;
  const canNext = activeIndex >= 0 && activeIndex < periods.length - 1;

  const handlePrev = () => {
    if (!canPrev) return;
    setSelectedPeriodKey(periods[activeIndex - 1].key);
  };

  const handleNext = () => {
    if (!canNext) return;
    const nextIdx = activeIndex + 1;
    setSelectedPeriodKey(nextIdx === periods.length - 1 ? null : periods[nextIdx].key);
  };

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

  let chart: React.ReactNode;
  if (isError && snapshots.length === 0) {
    chart = (
      <p className="flex flex-1 items-center justify-center text-center text-xs text-danger">
        Gagal memuat tren burn rate.
      </p>
    );
  } else if (isLoading && snapshots.length === 0) {
    chart = (
      <PanelSkeleton shape="chart" label="Memuat tren pemakaian kuota…"/>
    );
  } else if (!activePeriod) {
    chart = (
      <p className="flex flex-1 items-center justify-center px-2 text-center text-xs text-forest-muted">
        {EMPTY_MESSAGE}
      </p>
    );
  } else {
    const firstPointMs = Date.parse(activePeriod.points[0].recordedAt);
    const lastPointMs = Date.parse(
      activePeriod.points[activePeriod.points.length - 1].recordedAt,
    );
    const minT = Math.min(activePeriod.startMs, firstPointMs);
    const maxT = Math.max(activePeriod.endMs, lastPointMs);
    const span = maxT > minT ? maxT - minT : 1;

    const xAt = (ms: number) => PAD_X + ((ms - minT) / span) * (CHART_W - PAD_X * 2);
    const x = (iso: string) => xAt(Date.parse(iso));
    const y = (pct: number) =>
      CHART_H - 2 - (Math.max(0, Math.min(100, pct)) / 100) * (CHART_H - 2 - PAD_Y);

    const dayTicks = buildDailyTicks(minT, maxT);

    const visibleLabels: { t: number; centerPct: number; label: string }[] = [];
    if (axisWidth > 0) {
      const plotLeft = (PAD_X / CHART_W) * axisWidth;
      const plotRight = ((CHART_W - PAD_X) / CHART_W) * axisWidth;
      let lastRight = -Infinity;
      for (const t of dayTicks) {
        const label = dayMonthFmt.format(new Date(t));
        const center = (xAt(t) / CHART_W) * axisWidth;
        const halfWidth = label.length * 3;
        if (center - halfWidth < plotLeft || center + halfWidth > plotRight) continue;
        if (center - halfWidth < lastRight + 6) continue;
        lastRight = center + halfWidth;
        visibleLabels.push({ t, centerPct: (center / axisWidth) * 100, label });
      }
    }

    const pts = activePeriod.points;
    const singlePoint = pts.length === 1 ? pts[0] : null;
    const polyPoints = pts.map((p) => `${x(p.recordedAt)},${y(p.remainingPct)}`).join(" ");
    const areaPoints = `${x(pts[0].recordedAt)},${y(0)} ${polyPoints} ${x(pts[pts.length - 1].recordedAt)},${y(0)}`;

    chart = (
      <div className="flex min-h-[137px] flex-1 flex-col lg:min-h-0">
        <svg
          key={activePeriod.key}
          viewBox={`0 0 ${CHART_W} ${CHART_H}`}
          preserveAspectRatio="none"
          className="min-h-0 w-full flex-1"
          role="img"
          aria-label={`Grafik burn rate Gemini periode ${formatRangeShort(activePeriod.startMs, activePeriod.endMs)}`}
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
          {dayTicks.map((t) => (
            <line
              key={t}
              x1={xAt(t)}
              y1={PAD_Y}
              x2={xAt(t)}
              y2={CHART_H - 2}
              stroke="var(--color-sand)"
              opacity={0.45}
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {singlePoint ? (
            <line
              x1={x(singlePoint.recordedAt)}
              y1={y(singlePoint.remainingPct)}
              x2={x(singlePoint.recordedAt)}
              y2={y(singlePoint.remainingPct)}
              stroke={primaryColor}
              strokeWidth={6}
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          ) : (
            <g>
              <polygon
                points={areaPoints}
                fill={primaryColor}
                opacity={0.18}
                className="chart-area-fade"
              />
              <polyline
                points={polyPoints}
                fill="none"
                stroke={primaryColor}
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
                pathLength={1}
                className="chart-line-draw"
              />
            </g>
          )}
        </svg>
        <div
          ref={setAxisEl}
          className="relative mt-0.5 h-[15px] text-[10px] text-forest-muted tabular-nums"
        >
          {visibleLabels.map(({ t, centerPct, label }) => (
            <span
              key={t}
              className="absolute top-0 -translate-x-1/2 whitespace-nowrap"
              style={{ left: `${centerPct}%` }}
            >
              {label}
            </span>
          ))}
        </div>
      </div>
    );
  }

  return (
    <Card compact className="flex h-full min-h-0 flex-col gap-1.5 overflow-hidden">
      <SectionHeader
        className="flex-wrap gap-y-1"
        title={
          <span className="inline-flex min-w-0 items-baseline gap-1.5">
            <span className="shrink-0">Pemakaian kuota</span>
            <span className="min-w-0 truncate font-sans text-[11px] font-normal text-forest-muted">
              · Gemini{lastReading && ` · Sisa ${Math.round(lastReading.remainingPct)}%`}
            </span>
          </span>
        }
        right={
          activePeriod ? (
            <div className="flex shrink-0 items-center gap-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={handlePrev}
                    disabled={!canPrev}
                    aria-label="Pekan sebelumnya"
                    className="pressable inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sage-soft/70 text-forest transition-colors hover:bg-sage-soft disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft size={12} aria-hidden />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom">Pekan sebelumnya</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="min-w-[68px] text-center text-[10px] font-medium text-forest-muted tabular-nums">
                    {formatRangeShort(activePeriod.startMs, activePeriod.endMs)}
                  </span>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  Periode: {formatRangeFull(activePeriod.startMs, activePeriod.endMs)}
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={handleNext}
                    disabled={!canNext}
                    aria-label="Pekan berikutnya"
                    className="pressable inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sage-soft/70 text-forest transition-colors hover:bg-sage-soft disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronRight size={12} aria-hidden />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom">Pekan berikutnya</TooltipContent>
              </Tooltip>
            </div>
          ) : undefined
        }
      />
      {chart}
    </Card>
  );
}
