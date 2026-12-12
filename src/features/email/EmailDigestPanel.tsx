import { useRef, useState, type KeyboardEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { qk } from "../../app/queryClient";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { SectionHeader } from "../../components/ui/SectionHeader";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/Tooltip";
import { listSyncSources } from "../../integrations/syncRegistry";
import { cn } from "../../lib/cn";
import type { EmailCategory, EmailDigest, LocalDate } from "../../types/domain";
import { AiSummaryDialog } from "./AiSummaryDialog";
import { EmailDigestCard } from "./EmailDigestCard";
import { useEmailDigests, useEmailSyncNow } from "./useEmailDigests";

const FILTERS: readonly (EmailCategory | "Semua")[] = ["Semua", "Action", "Schedule", "FYI"];

export interface EmailDigestPanelProps {
  today: LocalDate;
}

export function EmailDigestPanel({ today }: EmailDigestPanelProps) {
  const [category, setCategory] = useState<EmailCategory | "Semua">("Semua");
  const [activeAiDigest, setActiveAiDigest] = useState<EmailDigest | null>(null);
  const filterRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const { data, isPending, isError } = useEmailDigests(category);
  const syncNow = useEmailSyncNow();

  const { data: sourceStatuses } = useQuery({
    queryKey: qk.syncSources,
    queryFn: () => Promise.all(listSyncSources().map((s) => s.getStatus())),
  });
  const emailStatus = sourceStatuses?.find((s) => s.id === "email-outlook");
  const isOffline = emailStatus?.state === "offline";

  function handleFilterKeyDown(e: KeyboardEvent<HTMLDivElement>): void {
    const isNext = e.key === "ArrowRight" || e.key === "ArrowDown";
    const isPrev = e.key === "ArrowLeft" || e.key === "ArrowUp";
    if (!isNext && !isPrev) return;
    e.preventDefault();
    const index = FILTERS.indexOf(category);
    const next = isNext
      ? (index + 1) % FILTERS.length
      : (index - 1 + FILTERS.length) % FILTERS.length;
    setCategory(FILTERS[next]);
    filterRefs.current[next]?.focus();
  }

  return (
    <div id="email-digest-panel">
      <Card compact className="flex flex-col gap-3">
        <SectionHeader
          title="Rangkuman Email 48 Jam"
          right={
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => syncNow.mutate()}
                  disabled={syncNow.isPending}
                  aria-label="Segarkan rangkuman email"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-forest-muted transition-colors hover:bg-sand/60 hover:text-forest disabled:opacity-50 sm:h-8 sm:w-8"
                >
                  <RefreshCw
                    size={14}
                    aria-hidden
                    className={cn(syncNow.isPending && "animate-spin")}
                  />
                </button>
              </TooltipTrigger>
              <TooltipContent>Segarkan</TooltipContent>
            </Tooltip>
          }
        />

        {isOffline ? (
          <p className="rounded-[var(--radius-control)] bg-sand/60 px-3 py-2 text-sm text-forest-muted">
            Classic Outlook sedang tertutup. Menampilkan cache terakhir.
          </p>
        ) : null}

        <div
          role="radiogroup"
          aria-label="Filter kategori email"
          onKeyDown={handleFilterKeyDown}
          className="grid w-full grid-cols-4 gap-0.5 rounded-full border border-sand bg-cream p-0.5"
        >
          {FILTERS.map((option, i) => (
            <button
              key={option}
              ref={(el) => {
                filterRefs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={category === option}
              tabIndex={category === option ? 0 : -1}
              onClick={() => setCategory(option)}
              className={cn(
                "min-h-11 rounded-full px-2.5 text-xs transition-colors sm:min-h-9",
                category === option
                  ? "bg-[var(--color-forest)] font-medium text-cream"
                  : "text-forest-muted hover:bg-sand/60 hover:text-forest",
              )}
            >
              {option}
            </button>
          ))}
        </div>

        {isPending ? (
          <p className="text-sm text-forest-muted">Memuat rangkuman email…</p>
        ) : isError || !data ? (
          <p className="text-sm text-danger">Gagal memuat rangkuman email.</p>
        ) : data.length === 0 ? (
          <EmptyState
            compact
            title={category === "Semua" ? "Belum ada email tersinkron" : `Tidak ada email ${category}`}
            description={
              category === "Semua"
                ? "Sinkronkan Classic Outlook untuk melihat rangkuman 48 jam terakhir."
                : "Semua email kategori ini sudah diarsipkan atau belum ada yang tersinkron."
            }
          />
        ) : (
          <div className="flex flex-col gap-2">
            {data.map((digest) => (
              <EmailDigestCard
                key={digest.id}
                digest={digest}
                today={today}
                onAiSummary={(item) => setActiveAiDigest(item)}
              />
            ))}
          </div>
        )}
      </Card>
      {activeAiDigest ? (
        <AiSummaryDialog
          digest={activeAiDigest}
          open={true}
          onOpenChange={(open) => {
            if (!open) setActiveAiDigest(null);
          }}
        />
      ) : null}
    </div>
  );
}
