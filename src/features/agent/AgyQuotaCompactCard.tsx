import { PanelSkeleton } from "../../components/ui/PanelSkeleton";
import type { CSSProperties } from "react";
import { RefreshCw } from "lucide-react";
import { Card } from "../../components/ui/Card";
import { SectionHeader } from "../../components/ui/SectionHeader";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/Tooltip";
import { cn } from "../../lib/cn";
import {
  computeQuotaPace,
  formatResetPaceText,
  formatUpdatedRelative,
  isGeminiQuota,
  sortQuotaItems,
  type QuotaItem,
  type QuotaPaceStatus,
} from "../quota/quotaParser";

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

const resetDateFmt = new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short" });

function formatResetDate(item: QuotaItem): string {
  if (!item.resetAt) return "-";
  const target = new Date(item.resetAt);
  if (Number.isNaN(target.getTime())) return "-";
  return `${resetDateFmt.format(target).replace(" ", "-")} - ${pad2(target.getHours())}:${pad2(target.getMinutes())}`;
}

function formatCountdown(item: QuotaItem): string | null {
  if (!item.resetAt) return null;
  const targetMs = new Date(item.resetAt).getTime();
  if (Number.isNaN(targetMs)) return null;

  const diffMin = Math.max(0, Math.floor((targetMs - Date.now()) / 60_000));
  const days = Math.floor(diffMin / 1440);
  const hours = Math.floor((diffMin % 1440) / 60);
  const mins = diffMin % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (mins > 0 || parts.length === 0) parts.push(`${mins}m`);
  return parts.join(" ");
}

function formatCompactGeminiTitle(item: QuotaItem): string {
  const win = (item.windowLabel ?? "").toLowerCase();
  if (win === "5h") return "Gemini · 5 jam";
  if (win === "weekly") return "Gemini · Mingguan";
  return item.label;
}

export function barColorClass(percent: number): string {
  if (percent <= 20) return "bg-danger";
  if (percent <= 40) return "bg-warn";
  return "bg-sage";
}

export function usedBarColorClass(usedPercent: number): string {
  if (usedPercent >= 80) return "bg-danger";
  if (usedPercent >= 60) return "bg-warn";
  return "bg-sage";
}

export function paceBarColorClass(status: QuotaPaceStatus): string {
  if (status === "exhausted") return "bg-danger";
  if (status === "over_pace") return "bg-[var(--color-warn-strong)]";
  return "bg-sage";
}

export function paceTextColorClass(status: QuotaPaceStatus): string {
  if (status === "exhausted") return "text-danger";
  if (status === "over_pace") return "text-[var(--color-warn-text)]";
  return "text-[var(--color-sage-strong)]";
}

export function paceDotColorClass(status: QuotaPaceStatus): string {
  if (status === "exhausted") return "bg-danger";
  if (status === "over_pace") return "bg-[var(--color-warn-strong)]";
  return "bg-[var(--color-sage-strong)]";
}

export function AgyQuotaCompactCard({
  items,
  dataUpdatedAt = 0,
  isLoading,
  isFetching,
  isError,
  onRefresh,
}: {
  items: QuotaItem[];
  dataUpdatedAt?: number;
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
  onRefresh: () => void;
}) {
  const sortedItems = sortQuotaItems(items);
  const updatedText = formatUpdatedRelative(dataUpdatedAt);

  return (
    <Card compact className="flex h-full min-h-0 flex-col justify-between gap-2 overflow-hidden">
      <SectionHeader
        title={
          <span className="inline-flex min-w-0 items-baseline gap-1.5">
            <span className="shrink-0">Antigravity</span>
            <span className="min-w-0 truncate font-sans text-xs font-normal text-forest-muted">
              · Pro
            </span>
          </span>
        }
        right={
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onRefresh}
                disabled={isFetching}
                aria-label="Refresh kuota"
                className="pressable inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sage-soft/70 text-forest transition-colors hover:bg-sage-soft disabled:opacity-60 lg:h-7 lg:w-7"
              >
                <RefreshCw
                  size={12}
                  aria-hidden
                  className={isFetching ? "animate-spin" : undefined}
                />
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom">
              {updatedText ? `Refresh kuota · ${updatedText}` : "Refresh kuota"}
            </TooltipContent>
          </Tooltip>
        }
      />

      {isLoading && sortedItems.length === 0 ? (
        <PanelSkeleton shape="summary" label="Memuat kuota…"/>
      ) : isError && sortedItems.length === 0 ? (
        <p className="text-xs text-forest-muted">Kuota tidak tersedia</p>
      ) : sortedItems.length === 0 ? (
        <p className="text-xs text-forest-muted">Kuota belum tersedia</p>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col justify-between gap-1.5 overflow-y-auto lg:-mr-3 lg:pr-1 lg:[scrollbar-gutter:stable]">
          {sortedItems.map((item) => {
            const usedPct = Math.max(0, Math.min(100, item.usedPercent));
            const isGemini = isGeminiQuota(item);
            const pace = isGemini ? computeQuotaPace(item) : null;
            const countdown = formatCountdown(item);

            if (isGemini) {
              const title = formatCompactGeminiTitle(item);
              const barClass = pace
                ? paceBarColorClass(pace.status)
                : usedBarColorClass(usedPct);
              const pctColorClass = pace
                ? pace.status === "on_track"
                  ? "text-forest"
                  : paceTextColorClass(pace.status)
                : "text-forest";

              const content = (
                <div key={item.id} className="flex flex-col gap-0.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-xs font-medium text-forest">
                      {title}
                    </span>
                    <span
                      className={cn(
                        "shrink-0 text-xs font-semibold tabular-nums",
                        pctColorClass,
                      )}
                    >
                      {usedPct}%
                    </span>
                  </div>

                  <div className="relative py-0.5">
                    <div
                      className="h-1.5 w-full overflow-hidden rounded-full bg-sand"
                      role="progressbar"
                      aria-label={`${title} terpakai`}
                      aria-valuenow={usedPct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className={cn(
                          "progress-fill h-full w-full rounded-full",
                          barClass,
                        )}
                        style={
                          {
                            transform: `scaleX(${usedPct / 100})`,
                            "--progress": usedPct / 100,
                          } as CSSProperties
                        }
                      />
                    </div>
                    {pace ? (
                      <span
                        aria-hidden
                        className="pointer-events-none absolute top-1/2 h-3 w-[2px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-forest"
                        style={{ left: `${pace.elapsedFraction * 100}%` }}
                      />
                    ) : null}
                  </div>

                  <div className="flex items-baseline justify-between gap-1.5 text-xs leading-tight">
                    {pace?.compactStatusText ? (
                      <span
                        className={cn(
                          "inline-flex min-w-0 items-center gap-1 truncate font-medium",
                          paceTextColorClass(pace.status),
                        )}
                      >
                        <span
                          aria-hidden
                          className={cn(
                            "h-1.5 w-1.5 shrink-0 rounded-full",
                            paceDotColorClass(pace.status),
                          )}
                        />
                        <span className="truncate">{pace.compactStatusText}</span>
                      </span>
                    ) : (
                      <span />
                    )}
                    <span className="shrink-0 whitespace-nowrap text-forest-muted tabular-nums">
                      {formatResetPaceText(item)}
                    </span>
                  </div>
                </div>
              );

              return item.resetAt ? (
                <Tooltip key={item.id}>
                  <TooltipTrigger asChild>{content}</TooltipTrigger>
                  <TooltipContent side="bottom" align="end" className="tooltip-arrow-end">
                    {pace?.statusText ? `${pace.statusText} · ` : ""}
                    Reset: {formatResetDate(item)}
                  </TooltipContent>
                </Tooltip>
              ) : (
                content
              );
            }

            const content = (
              <div key={item.id} className="flex flex-col gap-0.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-xs font-medium text-forest">
                    {item.label}
                  </span>
                  <span className="flex shrink-0 items-baseline gap-1 whitespace-nowrap tabular-nums">
                    {countdown ? (
                      <>
                        <span className="text-xs text-forest-muted">{countdown}</span>
                        <span className="text-xs text-forest-muted">-</span>
                      </>
                    ) : null}
                    <span className="text-xs font-semibold text-forest">{usedPct}%</span>
                  </span>
                </div>
                <div
                  className="h-1.5 w-full overflow-hidden rounded-full bg-sand"
                  role="progressbar"
                  aria-label={`${item.label} terpakai`}
                  aria-valuenow={usedPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className={cn(
                      "progress-fill h-full w-full rounded-full",
                      usedBarColorClass(usedPct),
                    )}
                    style={
                      {
                        transform: `scaleX(${usedPct / 100})`,
                        "--progress": usedPct / 100,
                      } as CSSProperties
                    }
                  />
                </div>
              </div>
            );

            return countdown ? (
              <Tooltip key={item.id}>
                <TooltipTrigger asChild>{content}</TooltipTrigger>
                <TooltipContent side="bottom" align="end" className="tooltip-arrow-end">
                  Reset: {formatResetDate(item)}
                </TooltipContent>
              </Tooltip>
            ) : (
              content
            );
          })}
        </div>
      )}
    </Card>
  );
}
