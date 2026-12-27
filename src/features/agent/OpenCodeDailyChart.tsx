import { PanelSkeleton } from "../../components/ui/PanelSkeleton";
import { useMemo, useState } from "react";
import { Card } from "../../components/ui/Card";
import { SectionHeader } from "../../components/ui/SectionHeader";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { formatCompactTokens, formatUsd } from "../../lib/agentFormat";
import type { OpenCodeDailyPoint, OpenCodeDailyStatsResponse } from "../../types/ipc";

const CHART_W = 420;
const CHART_H = 120;
type Metric = "tokens" | "cost";
type Days = 7 | 14 | 30;

const DAY_OPTIONS = [
  { value: "7", label: "7H" },
  { value: "14", label: "14H" },
  { value: "30", label: "30H" },
] as const;

const METRIC_OPTIONS = [
  { value: "tokens", label: "Tokens" },
  { value: "cost", label: "Cost" },
] as const;

const EMPTY_POINT = (date: string): OpenCodeDailyPoint => ({
  date,
  totalTokens: 0,
  inputTokens: 0,
  outputTokens: 0,
  reasoningTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  costUsd: 0,
  messageCount: 0,
});

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function dateKey(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function fillDays(points: OpenCodeDailyPoint[], days: Days): OpenCodeDailyPoint[] {
  const byDate = new Map(points.map((p) => [p.date.slice(0, 10), p]));
  const now = new Date();
  const lastDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const result: OpenCodeDailyPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(lastDate.getFullYear(), lastDate.getMonth(), lastDate.getDate() - i);
    const key = dateKey(d);
    result.push(byDate.get(key) ?? EMPTY_POINT(key));
  }
  return result;
}

function tooltipText(p: OpenCodeDailyPoint): string {
  return [
    p.date,
    `Total ${formatCompactTokens(p.totalTokens)} token`,
    `Input ${formatCompactTokens(p.inputTokens)}`,
    `Output ${formatCompactTokens(p.outputTokens)}`,
    `Reasoning ${formatCompactTokens(p.reasoningTokens)}`,
    `Cache Read ${formatCompactTokens(p.cacheReadTokens)}`,
    `Cache Write ${formatCompactTokens(p.cacheWriteTokens)}`,
    `${p.messageCount} pesan`,
    `Cost ${formatUsd(p.costUsd)}`,
  ].join("\n");
}

export function OpenCodeDailyChart({
  stats,
  isLoading,
  isError = false,
  days,
  onDaysChange,
}: {
  stats: OpenCodeDailyStatsResponse | undefined;
  isLoading: boolean;
  isError?: boolean;
  days: Days;
  onDaysChange: (d: Days) => void;
}) {
  const [metric, setMetric] = useState<Metric>("tokens");

  const filled = useMemo(
    () => (stats?.status === "ok" ? fillDays(stats.days, days) : []),
    [stats, days],
  );
  const totalTokens = filled.reduce((sum, p) => sum + p.totalTokens, 0);
  const totalCost = filled.reduce((sum, p) => sum + p.costUsd, 0);
  const totalLabel = metric === "tokens" ? formatCompactTokens(totalTokens) : formatUsd(totalCost);
  const allZero = filled.length > 0 && filled.every((p) => p.totalTokens === 0 && p.costUsd === 0);

  let body: React.ReactNode;
  if (isLoading && !stats) {
    body = (
      <PanelSkeleton shape="chart" label="Memuat statistik…"/>
    );
  } else if (stats?.status === "missing") {
    body = (
      <div className="flex flex-1 flex-col items-center justify-center gap-1 px-2 text-center">
        <p className="text-xs font-medium text-forest">opencode.db tidak ditemukan</p>
        {stats.dbPath ? (
          <p className="w-full truncate text-[10px] text-forest-muted" title={stats.dbPath}>
            {stats.dbPath}
          </p>
        ) : null}
      </div>
    );
  } else if (stats?.status === "schema_unsupported") {
    body = (
      <p className="flex flex-1 items-center justify-center px-2 text-center text-xs text-forest-muted">
        Skema opencode.db belum didukung
      </p>
    );
  } else if (stats?.status === "error") {
    body = (
      <p className="flex flex-1 items-center justify-center px-2 text-center text-xs text-forest-muted">
        {stats.error ?? "Gagal memuat statistik OpenCode."}
      </p>
    );
  } else if (isError && !stats) {
    body = (
      <p className="flex flex-1 items-center justify-center px-2 text-center text-xs text-danger">
        Gagal memuat statistik OpenCode.
      </p>
    );
  } else if (!stats) {
    body = (
      <p className="flex flex-1 items-center justify-center px-2 text-center text-xs text-forest-muted">
        Data OpenCode belum tersedia.
      </p>
    );
  } else if (allZero) {
    body = (
      <p className="flex flex-1 items-center justify-center px-2 text-center text-xs text-forest-muted">
        Belum ada aktivitas OpenCode pada {days}H terakhir.
      </p>
    );
  } else {
    const values = filled.map((p) => (metric === "tokens" ? p.totalTokens : p.costUsd));
    let max = 0;
    for (const v of values) {
      if (Number.isFinite(v) && v > max) max = v;
    }
    const slotW = CHART_W / filled.length;
    const barW = Math.max(2, slotW * 0.62);
    const chartH = CHART_H - 4;
    body = (
      <div className="flex min-h-[120px] flex-1 flex-col lg:min-h-0">
        <svg
          viewBox={`0 0 ${CHART_W} ${CHART_H}`}
          preserveAspectRatio="none"
          className="min-h-0 w-full flex-1"
          role="img"
          aria-label="Grafik harian OpenCode"
        >
          <line
            x1={0}
            y1={CHART_H - 2}
            x2={CHART_W}
            y2={CHART_H - 2}
            stroke="var(--color-sand)"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
          {filled.map((p, i) => {
            const v = values[i] ?? 0;
            const h = max > 0 ? (v / max) * chartH : 0;
            const bx = i * slotW + (slotW - barW) / 2;
            const by = CHART_H - 2 - h;
            return (
              <rect
                key={`${days}-${metric}-${p.date}`}
                x={bx}
                y={by}
                width={barW}
                height={h}
                rx={2}
                fill={metric === "tokens" ? "var(--color-sage-strong)" : "var(--color-warn-strong)"}
                className="chart-bar-grow"
                style={{ animationDelay: `${Math.min(i, 12) * 20}ms` }}
              >
                <title>{tooltipText(p)}</title>
              </rect>
            );
          })}
        </svg>
        <div className="relative mt-0.5 h-4 text-[10px] text-forest-muted">
          <span
            className="absolute top-0 -translate-x-1/2 whitespace-nowrap"
            style={{ left: `${(0.5 / filled.length) * 100}%` }}
          >
            {filled[0]?.date.slice(5)}
          </span>
          <span
            className="absolute top-0 -translate-x-1/2 whitespace-nowrap"
            style={{ left: `${(1 - 0.5 / filled.length) * 100}%` }}
          >
            {filled[filled.length - 1]?.date.slice(5)}
          </span>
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
            <span className="truncate">OpenCode Harian</span>
            {stats?.status === "ok" ? (
              <span className="shrink-0 font-sans text-[11px] font-normal text-forest-muted tabular-nums">
                · {totalLabel}{filled.length > 0 && ` · ${filled.filter(p => p.totalTokens > 0 || p.costUsd > 0).length} hari aktif`}
              </span>
            ) : null}
          </span>
        }
        right={
          <div className="flex shrink-0 items-center gap-1.5">
            <SegmentedControl
              aria-label="Rentang hari"
              size="xs"
              value={String(days) as "7" | "14" | "30"}
              options={DAY_OPTIONS}
              onValueChange={(next) => onDaysChange(Number(next) as Days)}
            />
            <SegmentedControl
              aria-label="Metrik"
              size="xs"
              value={metric}
              options={METRIC_OPTIONS}
              onValueChange={setMetric}
            />
          </div>
        }
      />
      {body}
    </Card>
  );
}
