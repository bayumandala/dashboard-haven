import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Card } from "../../components/ui/Card";
import { SectionHeader } from "../../components/ui/SectionHeader";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import {
  buildHeatmapGrid,
  type HeatmapCell,
  type HeatmapLevel,
} from "../../lib/activityHeatmap";
import { formatCompactTokens } from "../../lib/agentFormat";
import { cn } from "../../lib/cn";
import type { ActivityHeatmapResponse, ActivitySourceFilter } from "../../types/ipc";

const MIN_CELL = 11;
const MAX_CELL = 18;
const GAP = 3;
const MONTH_HEADER_HEIGHT = 14;
const DEFAULT_WEEKS = 52;
const DAY_LABELS = ["Sen", "", "Rab", "", "Jum", "", ""];

const SOURCE_OPTIONS = [
  { value: "all", label: "Semua" },
  { value: "agy", label: "AGY" },
  { value: "opencode", label: "OpenCode" },
  { value: "haven", label: "Haven" },
] as const;

const LEVEL_CLASS: Record<HeatmapLevel, string> = {
  0: "bg-sand/55 border border-sand",
  1: "bg-sage-soft/60 border border-sage-soft/80",
  2: "bg-sage/85 border border-sage",
  3: "bg-sage-strong/85 border border-sage-strong",
  4: "bg-forest border border-forest",
};

const DATE_FORMAT = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

function formatCellDate(dateKey: string): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  return DATE_FORMAT.format(new Date(year, (month ?? 1) - 1, day ?? 1));
}

function cellTooltip(cell: HeatmapCell): string {
  const agyEstimate = cell.day.agyFallbackUsed ? " (estimasi kuota)" : "";
  return [
    formatCellDate(cell.date),
    `OpenCode: ${cell.day.opencodeMessages} pesan (${formatCompactTokens(cell.day.opencodeTokens)} token)`,
    `Haven: ${cell.day.havenTasks} task`,
    `AGY: ${cell.day.agySteps} step${agyEstimate}`,
  ].join("\n");
}

function cellAriaLabel(cell: HeatmapCell): string {
  return `${formatCellDate(cell.date)}: ${cell.day.opencodeMessages} pesan OpenCode, ${cell.day.havenTasks} task Haven, ${cell.day.agySteps} step AGY`;
}

export function ActivityHeatmapCard({
  className,
  data,
  isLoading,
  isError = false,
  selectedDate,
  onSelectDate,
}: {
  className?: string;
  data: ActivityHeatmapResponse | undefined;
  isLoading: boolean;
  isError?: boolean;
  selectedDate: string | null;
  onSelectDate: (date: string | null) => void;
}) {
  const [source, setSource] = useState<ActivitySourceFilter>("all");
  const [gridWidth, setGridWidth] = useState(0);
  const [bodyHeight, setBodyHeight] = useState(0);
  const gridObserverRef = useRef<ResizeObserver | null>(null);
  const bodyObserverRef = useRef<ResizeObserver | null>(null);

  const setBodyEl = useCallback((el: HTMLDivElement | null) => {
    bodyObserverRef.current?.disconnect();
    bodyObserverRef.current = null;
    if (!el) return;
    setBodyHeight(el.getBoundingClientRect().height);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const height = entries[0]?.contentRect.height;
      if (height) setBodyHeight(height);
    });
    observer.observe(el);
    bodyObserverRef.current = observer;
  }, []);

  const setGridEl = useCallback((el: HTMLDivElement | null) => {
    gridObserverRef.current?.disconnect();
    gridObserverRef.current = null;
    if (!el) return;
    setGridWidth(el.getBoundingClientRect().width);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width) setGridWidth(width);
    });
    observer.observe(el);
    gridObserverRef.current = observer;
  }, []);

  useEffect(
    () => () => {
      gridObserverRef.current?.disconnect();
      bodyObserverRef.current?.disconnect();
    },
    [],
  );

  const visibleWeeks =
    gridWidth > 0
      ? Math.max(12, Math.min(52, Math.floor((gridWidth + GAP) / (MIN_CELL + GAP))))
      : DEFAULT_WEEKS;

  const maxCellByWidth =
    gridWidth > 0
      ? Math.floor((gridWidth - GAP * (visibleWeeks - 1)) / visibleWeeks)
      : MIN_CELL;
  const maxCellByHeight =
    bodyHeight > 0
      ? Math.floor((bodyHeight - (MONTH_HEADER_HEIGHT + GAP) - GAP * 6) / 7)
      : MAX_CELL;
  const cellSize = Math.max(
    MIN_CELL,
    Math.min(MAX_CELL, maxCellByWidth, maxCellByHeight),
  );

  const grid = useMemo(
    () => buildHeatmapGrid(data?.days ?? [], source, visibleWeeks),
    [data?.days, source, visibleWeeks],
  );

  const monthLabelByWeek = useMemo(() => {
    const map = new Map<number, string>();
    for (const label of grid.monthLabels) map.set(label.weekIndex, label.label);
    return map;
  }, [grid.monthLabels]);

  let body: React.ReactNode;
  if (isError && !data) {
    body = (
      <p className="flex flex-1 items-center justify-center text-center text-xs text-danger">
        Gagal memuat heatmap aktivitas.
      </p>
    );
  } else if (isLoading && !data) {
    body = (
      <p className="flex flex-1 items-center justify-center text-center text-xs text-forest-muted">
        Memuat aktivitas…
      </p>
    );
  } else {
    body = (
      <>
        <div ref={setBodyEl} className="flex min-h-0 flex-1 items-center overflow-hidden">
          <div className="flex w-full gap-1.5">
            <div
              aria-hidden
              className="flex w-6 shrink-0 flex-col gap-[3px] pt-[17px] text-[10px] leading-none text-forest-muted"
            >
              {DAY_LABELS.map((label, row) => (
                <span key={row} className="flex items-center" style={{ height: cellSize }}>
                  {label}
                </span>
              ))}
            </div>
            <div ref={setGridEl} className="min-w-0 flex-1">
              <div className="flex flex-col gap-[3px]">
                <div className="flex h-[14px] gap-[3px]">
                  {grid.weeks.map((_, weekIndex) => (
                    <div
                      key={weekIndex}
                      className="relative"
                      style={{ width: cellSize }}
                    >
                      {monthLabelByWeek.has(weekIndex) ? (
                        <span className="absolute top-0 left-0 whitespace-nowrap text-[10px] leading-none text-forest-muted">
                          {monthLabelByWeek.get(weekIndex)}
                        </span>
                      ) : null}
                    </div>
                  ))}
                </div>
                <div className="flex gap-[3px]">
                  {grid.weeks.map((week, weekIndex) => (
                    <div key={weekIndex} className="flex flex-col gap-[3px]">
                      {week.map((cell) => {
                        if (cell.inFuture) {
                          return (
                            <span
                              key={cell.date}
                              aria-hidden
                              className="block"
                              style={{ width: cellSize, height: cellSize }}
                            />
                          );
                        }
                        const isSelected = cell.date === selectedDate;
                        return (
                          <button
                            key={cell.date}
                            type="button"
                            title={cellTooltip(cell)}
                            aria-label={cellAriaLabel(cell)}
                            aria-pressed={isSelected}
                            onClick={() =>
                              onSelectDate(isSelected ? null : cell.date)
                            }
                            className={cn(
                              "pressable block shrink-0 rounded-[2px] transition-colors duration-150",
                              LEVEL_CLASS[cell.level],
                              isSelected &&
                                "ring-2 ring-forest ring-offset-1 ring-offset-cream",
                            )}
                            style={{ width: cellSize, height: cellSize }}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 text-[10px] text-forest-muted">
          <span className="tabular-nums">
            Streak {grid.currentStreak} hari
            {data?.agySource === "quota_fallback" ? " · AGY: estimasi kuota" : ""}
          </span>
          <div className="flex items-center gap-1">
            <span>Kurang</span>
            {([0, 1, 2, 3, 4] as const).map((level) => (
              <span
                key={level}
                aria-hidden
                className={cn("h-2.5 w-2.5 rounded-[2px]", LEVEL_CLASS[level])}
              />
            ))}
            <span>Banyak</span>
          </div>
        </div>
      </>
    );
  }

  return (
    <Card compact className={cn("flex h-full min-h-0 flex-col gap-1.5 overflow-hidden", className)}>
      <SectionHeader
        className="flex-wrap gap-y-1"
        title={
          <span className="inline-flex min-w-0 items-baseline gap-1.5">
            <span className="truncate">Coding Streak</span>
            {data ? (
              <span className="shrink-0 font-sans text-[11px] font-normal text-forest-muted tabular-nums">
                · {grid.activeDays} hari aktif
              </span>
            ) : null}
          </span>
        }
        right={
          <SegmentedControl
            aria-label="Filter sumber aktivitas"
            size="xs"
            value={source}
            options={SOURCE_OPTIONS}
            onValueChange={setSource}
          />
        }
      />
      {body}
    </Card>
  );
}
