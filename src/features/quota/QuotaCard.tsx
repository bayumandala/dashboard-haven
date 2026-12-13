import type { CSSProperties } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { SectionHeader } from "../../components/ui/SectionHeader";
import { cn } from "../../lib/cn";
import { parseAgyQuota, type QuotaItem } from "./quotaParser";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/Tooltip";

async function fetchAgyQuota(): Promise<QuotaItem[]> {
  const raw = await invoke<unknown>("get_agy_quota");
  return parseAgyQuota(raw);
}

function barColorClass(percent: number): string {
  if (percent <= 20) return "bg-danger";
  if (percent <= 40) return "bg-warn";
  return "bg-sage";
}

export function QuotaCard({ intervalLabel = "60s" }: { intervalLabel?: string }) {
  const { data: items = [], isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ["agy-quota"],
    queryFn: fetchAgyQuota,
    refetchInterval: 60_000,
    staleTime: 30_000,
    retry: 1,
  });

  return (
    <Card compact className="flex flex-col gap-3.5">
      <SectionHeader
        title="Batas Penggunaan"
        right={
          <div className="flex items-center gap-1.5">
            <Badge variant="category">{intervalLabel}</Badge>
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

      {isLoading && items.length === 0 ? (
        <p className="text-xs text-forest-muted">Memuat kuota…</p>
      ) : isError && items.length === 0 ? (
        <p className="text-xs text-forest-muted">Kuota tidak tersedia</p>
      ) : (
        <div className="flex flex-col gap-3.5">
          {items.map((item) => {
            const pct = Math.max(0, Math.min(100, item.percent));
            return (
              <div key={item.id} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-medium text-forest truncate">
                    {item.label}
                  </span>
                  <span className="text-xs font-semibold text-forest tabular-nums shrink-0">
                    {pct}%
                  </span>
                </div>

                <div
                  className="h-2 w-full overflow-hidden rounded-full bg-sand"
                  role="progressbar"
                  aria-label={item.label}
                  aria-valuenow={pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className={cn("progress-fill h-full w-full rounded-full", barColorClass(pct))}
                    style={
                      {
                        transform: `scaleX(${pct / 100})`,
                        "--progress": pct / 100,
                      } as CSSProperties
                    }
                  />
                </div>

                <p className="text-[11px] text-forest-muted leading-snug">
                  {item.resetText}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
