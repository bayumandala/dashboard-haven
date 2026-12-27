import { PanelSkeleton } from "../../components/ui/PanelSkeleton";
import type { CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { Card } from "../../components/ui/Card";
import { SectionHeader } from "../../components/ui/SectionHeader";
import { cn } from "../../lib/cn";
import { fetchAndRecordAgyQuota } from "../agent/useAgentData";
import {
  paceBarColorClass,
  paceDotColorClass,
  paceTextColorClass,
  usedBarColorClass,
} from "../agent/AgyQuotaCompactCard";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/Tooltip";
import {
  computeQuotaPace,
  formatResetPaceText,
  formatUpdatedRelative,
  isGeminiQuota,
  sortQuotaItems,
  type QuotaItem,
} from "./quotaParser";

function formatGeminiTitle(item: QuotaItem): string {
  const win = (item.windowLabel ?? "").toLowerCase();
  if (win === "5h") return "Gemini · Sesi 5 jam";
  if (win === "weekly") return "Gemini · Minggu ini";
  return item.label;
}

export function QuotaCard({ intervalLabel = "60s" }: { intervalLabel?: string }) {
  const {
    data: items = [],
    dataUpdatedAt,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["agy-quota"],
    queryFn: () => fetchAndRecordAgyQuota(),
    refetchInterval: 60_000,
    staleTime: 30_000,
    retry: 1,
  });

  const sortedItems = sortQuotaItems(items);
  const updatedText = formatUpdatedRelative(dataUpdatedAt);

  return (
    <Card compact className="flex flex-col gap-3.5">
      <SectionHeader
        title="Batas Penggunaan"
        right={
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-forest-muted tabular-nums">
              {updatedText ?? intervalLabel}
            </span>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => void refetch()}
                  disabled={isFetching}
                  aria-label="Refresh kuota"
                  className="inline-flex h-11 w-11 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-full bg-sage-soft/70 text-forest transition-colors hover:bg-sage-soft disabled:opacity-60"
                >
                  <RefreshCw
                    size={11}
                    aria-hidden
                    className={isFetching ? "animate-spin" : undefined}
                  />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Refresh kuota</TooltipContent>
            </Tooltip>
          </div>
        }
      />

      {isLoading && sortedItems.length === 0 ? (
        <PanelSkeleton shape="summary" label="Memuat kuota…"/>
      ) : isError && sortedItems.length === 0 ? (
        <p className="text-xs text-forest-muted">Kuota tidak tersedia</p>
      ) : (
        <div className="flex flex-col gap-3.5">
          {sortedItems.map((item) => {
            const usedPct = Math.max(0, Math.min(100, item.usedPercent));
            const isGemini = isGeminiQuota(item);
            const pace = isGemini ? computeQuotaPace(item) : null;
            const title = isGemini ? formatGeminiTitle(item) : item.label;
            const barClass = pace
              ? paceBarColorClass(pace.status)
              : usedBarColorClass(usedPct);
            const pctColorClass = pace
              ? pace.status === "on_track"
                ? "text-forest"
                : paceTextColorClass(pace.status)
              : "text-forest";

            return (
              <div key={item.id} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-medium text-forest truncate">
                    {title}
                  </span>
                  <span
                    className={cn(
                      "text-xs font-semibold tabular-nums shrink-0",
                      pctColorClass,
                    )}
                  >
                    {usedPct}%
                  </span>
                </div>

                <div className="relative py-0.5">
                  <div
                    className="h-2 w-full overflow-hidden rounded-full bg-sand"
                    role="progressbar"
                    aria-label={`${title} terpakai`}
                    aria-valuenow={usedPct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div
                      className={cn("progress-fill h-full w-full rounded-full", barClass)}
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
                      className="pointer-events-none absolute top-1/2 h-3.5 w-[2px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-forest"
                      style={{ left: `${pace.elapsedFraction * 100}%` }}
                    />
                  ) : null}
                </div>

                {isGemini ? (
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-[11px] leading-snug">
                    {pace?.statusText ? (
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 font-medium",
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
                        <span>{pace.statusText}</span>
                      </span>
                    ) : (
                      <span />
                    )}
                    <span className="ml-auto text-forest-muted tabular-nums">
                      {formatResetPaceText(item)}
                    </span>
                  </div>
                ) : (
                  <p className="text-[11px] text-forest-muted leading-snug">
                    {item.resetText}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
