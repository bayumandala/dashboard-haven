import { PanelSkeleton } from "../../components/ui/PanelSkeleton";
import { useWorkspace } from "../../stores/workspace";
import { useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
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
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

export interface EmailDigestPanelProps {
  today: LocalDate;
}

export function EmailDigestPanel({ today }: EmailDigestPanelProps) {
  const [category, setCategory] = useState<EmailCategory | "Semua">("Action");
  const [activeAiDigest, setActiveAiDigest] = useState<EmailDigest | null>(null);
  const filterRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const { data, isPending, isError, refetch } = useEmailDigests(category);
  const readEmails = useWorkspace(s => s.readEmails);
  const unread = data?.filter(d => d.unread === true).length ?? 0;
  const localUnread = data?.filter(d => d.unread == null && !readEmails.includes(d.id)).length ?? 0;
  const [compact, setCompact] = useState(false);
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

  // Pill indikator aktif bergeser mengikuti gaya motion TabNav (menu Home–Daily Review).
  const trackRef = useRef<HTMLDivElement | null>(null);
  const activeIndex = FILTERS.indexOf(category);
  const [pill, setPill] = useState<{ left: number; right: number; top: number; height: number } | null>(
    null,
  );
  const [pillTransition, setPillTransition] = useState("none");
  const [hoverPill, setHoverPill] = useState<{
    index: number;
    left: number;
    width: number;
    top: number;
    height: number;
  } | null>(null);
  const prevIndexRef = useRef<number | null>(null);
  const trackWidthRef = useRef(0);
  const rafRef = useRef<number | null>(null);

  const measurePill = useCallback(
    (animate: boolean) => {
      const track = trackRef.current;
      const el = filterRefs.current[activeIndex];
      if (!track || !el || activeIndex < 0) return;
      const left = el.offsetLeft;
      const right = track.clientWidth - (el.offsetLeft + el.offsetWidth);
      trackWidthRef.current = track.clientWidth;
      const prev = prevIndexRef.current;
      prevIndexRef.current = activeIndex;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (!animate || reduced || prev === null || prev === activeIndex) {
        setPillTransition("none");
        setPill({ left, right, top: el.offsetTop, height: el.offsetHeight });
        return;
      }
      setPillTransition(
        activeIndex > prev
          ? `right 240ms ${EASE} 0ms, left 260ms ${EASE} 45ms`
          : `left 240ms ${EASE} 0ms, right 260ms ${EASE} 45ms`,
      );
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        setPill({ left, right, top: el.offsetTop, height: el.offsetHeight });
      });
    },
    [activeIndex],
  );

  const measurePillRef = useRef(measurePill);
  useLayoutEffect(() => {
    measurePillRef.current = measurePill;
  }, [measurePill]);

  useLayoutEffect(() => {
    measurePill(true);
  }, [measurePill, activeIndex]);

  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      if (track.clientWidth === trackWidthRef.current) return;
      setHoverPill(null);
      measurePillRef.current(false);
    });
    ro.observe(track);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(
    () => () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    },
    [],
  );

  return (
    <div id="email-digest-panel" data-compact={compact} className="flex min-h-0 flex-1 flex-col">
      <Card compact className="flex min-h-0 flex-1 flex-col gap-3">
        <SectionHeader
          className="shrink-0"
          title={unread ? `Email · ${unread} belum dibaca di Outlook` : localUnread ? `Email · ${localUnread} belum dibaca di Haven` : "Rangkuman email"}
          right={
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <button type="button" aria-pressed={compact} className="min-h-8 px-1 text-xs text-forest-muted hover:underline" onClick={() => setCompact(!compact)}>{compact ? "Perluas" : "Ringkas"}</button>
              <div
                ref={trackRef}
                role="radiogroup"
                aria-label="Filter kategori email"
                onKeyDown={handleFilterKeyDown}
                onMouseLeave={() => setHoverPill(null)}
                className="relative flex items-center gap-0.5 rounded-full border border-sand bg-cream p-0.5"
              >
                {hoverPill && hoverPill.index !== activeIndex ? (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute z-0 rounded-full bg-sand/60"
                    style={{
                      left: hoverPill.left,
                      width: hoverPill.width,
                      top: hoverPill.top,
                      height: hoverPill.height,
                    }}
                  />
                ) : null}
                {pill ? (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute z-0 rounded-full bg-sage-soft motion-reduce:transition-none"
                    style={{
                      left: pill.left,
                      right: pill.right,
                      top: pill.top,
                      height: pill.height,
                      transition: pillTransition,
                    }}
                  />
                ) : null}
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
                    onMouseEnter={(e) =>
                      setHoverPill({
                        index: i,
                        left: e.currentTarget.offsetLeft,
                        width: e.currentTarget.offsetWidth,
                        top: e.currentTarget.offsetTop,
                        height: e.currentTarget.offsetHeight,
                      })
                    }
                    className={cn(
                      "relative z-10 rounded-full px-2 py-0.5 text-xs transition-colors duration-200",
                      category === option
                        ? "font-semibold text-forest"
                        : "text-forest-muted hover:text-forest",
                    )}
                  >
                    {option === "Action" ? "Tindakan" : option === "Schedule" ? "Jadwal" : option === "FYI" ? "Info" : option}
                  </button>
                ))}
              </div>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => syncNow.mutate()}
                    disabled={syncNow.isPending}
                    aria-label="Segarkan rangkuman email"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sage-soft/70 text-forest transition-colors hover:bg-sage-soft disabled:opacity-60"
                  >
                    <RefreshCw
                      size={11}
                      aria-hidden
                      className={cn(syncNow.isPending && "animate-spin")}
                    />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom">Segarkan</TooltipContent>
              </Tooltip>
            </div>
          }
        />

        {isOffline ? (
          <p className="shrink-0 rounded-[var(--radius-control)] bg-sand/60 px-3 py-2 text-sm text-forest-muted">
            Classic Outlook sedang tertutup. Menampilkan cache terakhir.
          </p>
        ) : null}

        {isPending ? (
          <PanelSkeleton shape="email" label="Memuat rangkuman email…"/>
        ) : isError || !data ? (
          <p className="text-sm text-danger">Gagal memuat rangkuman email. <button className="underline" onClick={() => void refetch()}>Coba lagi</button></p>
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
          <div
            key={category}
            className="flex flex-col gap-2 lg:-mr-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-1 lg:[scrollbar-gutter:stable]"
          >
            {data.map((digest, i) => (
              <EmailDigestCard
                key={digest.id}
                digest={digest}
                today={today}
                onAiSummary={(item) => setActiveAiDigest(item)}
                style={{ animationDelay: `${Math.min(i, 8) * 90}ms` }}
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
