import type { CSSProperties } from "react";
import { RefreshCw } from "lucide-react";
import { Card } from "../../components/ui/Card";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/Tooltip";
import { cn } from "../../lib/cn";
import type { QuotaItem } from "../quota/quotaParser";

function barColorClass(percent: number): string {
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
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display truncate text-sm font-semibold text-forest">
          Kuota AGY Pro
        </h3>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onRefresh}
              disabled={isFetching}
              aria-label="Refresh kuota"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sage-soft/70 text-forest transition-colors hover:bg-sage-soft disabled:opacity-60"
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
      </div>

      {isLoading && items.length === 0 ? (
        <p className="text-xs text-forest-muted">Memuat kuota…</p>
      ) : isError && items.length === 0 ? (
        <p className="text-xs text-forest-muted">Kuota tidak tersedia</p>
      ) : items.length === 0 ? (
        <p className="text-xs text-forest-muted">Kuota belum tersedia</p>
      ) : (
        <div className="flex min-h-0 flex-col gap-1.5 overflow-hidden">
          {items.map((item) => {
            const pct = Math.max(0, Math.min(100, item.percent));
            return (
              <div key={item.id} className="flex flex-col gap-0.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-xs font-medium text-forest">
                    {item.label}
                  </span>
                  <span className="shrink-0 text-xs font-semibold text-forest tabular-nums">
                    {pct}%
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div
                    className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-sand"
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
                  <span className="max-w-[55%] shrink-0 truncate text-right text-[10px] text-forest-muted">
                    {item.resetText}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

export default AgyQuotaCompactCard;
