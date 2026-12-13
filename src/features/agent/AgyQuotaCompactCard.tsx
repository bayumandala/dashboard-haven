import type { CSSProperties } from "react";
import { RefreshCw } from "lucide-react";
import { Card } from "../../components/ui/Card";
import { SectionHeader } from "../../components/ui/SectionHeader";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/Tooltip";
import { cn } from "../../lib/cn";
import type { QuotaItem } from "../quota/quotaParser";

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

export function barColorClass(percent: number): string {
  if (percent <= 20) return "bg-danger";
  if (percent <= 40) return "bg-warn";
  return "bg-sage";
}

export function AgyQuotaCompactCard({
  items,
  isLoading,
  isFetching,
  isError,
  onRefresh,
}: {
  items: QuotaItem[];
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
  onRefresh: () => void;
}) {
  return (
    <Card compact className="flex h-full min-h-0 flex-col justify-between gap-2 overflow-hidden">
      <SectionHeader
        title={
          <span className="inline-flex min-w-0 items-baseline gap-1.5">
            <span className="shrink-0">Antigravity</span>
            <span className="min-w-0 truncate font-sans text-[11px] font-normal text-forest-muted">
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
            <TooltipContent side="bottom">Refresh kuota</TooltipContent>
          </Tooltip>
        }
      />

      {isLoading && items.length === 0 ? (
        <p className="text-xs text-forest-muted">Memuat kuota…</p>
      ) : isError && items.length === 0 ? (
        <p className="text-xs text-forest-muted">Kuota tidak tersedia</p>
      ) : items.length === 0 ? (
        <p className="text-xs text-forest-muted">Kuota belum tersedia</p>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col justify-between gap-1.5 overflow-y-auto lg:-mr-3 lg:pr-1 lg:[scrollbar-gutter:stable]">
          {items.map((item) => {
            const pct = Math.max(0, Math.min(100, item.percent));
            const countdown = formatCountdown(item);
            const content = (
              <div key={item.id} className="flex flex-col gap-0.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-xs font-medium text-forest">
                    {item.label}
                  </span>
                  <span className="flex shrink-0 items-baseline gap-1 whitespace-nowrap tabular-nums">
                    {countdown ? (
                      <>
                        <span className="text-[10px] text-forest-muted">{countdown}</span>
                        <span className="text-[10px] text-forest-muted">-</span>
                      </>
                    ) : null}
                    <span className="text-xs font-semibold text-forest">{pct}%</span>
                  </span>
                </div>
                <div
                  className="h-1.5 w-full overflow-hidden rounded-full bg-sand"
                  role="progressbar"
                  aria-label={item.label}
                  aria-valuenow={pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className={cn(
                      "progress-fill h-full w-full rounded-full",
                      barColorClass(pct),
                    )}
                    style={
                      {
                        transform: `scaleX(${pct / 100})`,
                        "--progress": pct / 100,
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
