import { PanelSkeleton } from "../../components/ui/PanelSkeleton";
import type { ReactNode } from "react";
import { RotateCw } from "lucide-react";
import { Card } from "../../components/ui/Card";
import { SectionHeader } from "../../components/ui/SectionHeader";
import {
  extractAgentCards,
  formatDurationSec,
  formatRelativeTime,
} from "../../lib/agentFormat";
import { cn } from "../../lib/cn";
import type { AgentTelemetryResponse } from "../../types/ipc";

const TONES = {
  sage: "bg-sage-soft/70 text-forest",
  warn: "bg-warn-soft text-warn-text",
  danger: "bg-danger-soft text-danger",
  neutral: "bg-sand/70 text-forest-muted",
} as const;

function toneOf(state: string): keyof typeof TONES {
  const value = state.toUpperCase();
  if (value === "WORKING" || value === "PASS" || value.startsWith("READY_")) return "sage";
  if (value === "RETRYING" || value === "BLOCKED" || value === "INTERRUPTED") return "warn";
  if (
    value === "FAIL" ||
    value === "REJECTED" ||
    value === "TIMEOUT" ||
    value.endsWith("ERROR")
  ) {
    return "danger";
  }
  return "neutral";
}

export type StateBadgeTone = keyof typeof TONES;

export function StateBadge({
  state,
  tone,
  title,
  children,
}: {
  state?: string;
  tone?: StateBadgeTone;
  title?: string;
  children?: ReactNode;
}) {
  const resolved = tone ?? (state ? toneOf(state) : "neutral");
  return (
    <span
      title={title}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-xs font-medium",
        TONES[resolved],
      )}
    >
      {children ?? state}
    </span>
  );
}

function pipelineState(
  telemetry: AgentTelemetryResponse | undefined,
): "WORKING" | "INTERRUPTED" | "IDLE" {
  if (telemetry?.isStale) return "INTERRUPTED";
  return telemetry?.isRunning ? "WORKING" : "IDLE";
}

export function AgentStatusPanel({
  projectName,
  telemetry,
  isLoading,
  isError = false,
}: {
  projectName: string | null;
  telemetry: AgentTelemetryResponse | undefined;
  isLoading: boolean;
  isError?: boolean;
}) {
  const cards = extractAgentCards(telemetry);

  return (
    <Card compact className="flex h-full min-h-0 flex-col gap-1.5 overflow-hidden">
      <SectionHeader
        title={
          <span className="inline-flex min-w-0 items-baseline gap-1.5">
            <span className="shrink-0">Status Agent</span>
            {projectName ? (
              <span className="min-w-0 truncate font-sans text-xs font-normal text-forest-muted">
                · {projectName}
              </span>
            ) : null}
          </span>
        }
        right={<StateBadge state={pipelineState(telemetry)} />}
      />

      {telemetry?.isStale ? (
        <p className="truncate rounded-[var(--radius-control)] bg-warn-soft px-2 py-1 text-xs font-medium text-warn-text">
          Stale Guard: {telemetry.staleReason ?? "telemetry berhenti diperbarui"}
        </p>
      ) : null}

      {isError && !telemetry ? (
        <p className="text-xs text-danger">Gagal memuat status agent.</p>
      ) : isLoading && !telemetry ? (
        <PanelSkeleton shape="list" label="Memuat status agent…"/>
      ) : !projectName ? (
        <p className="text-xs text-forest-muted">
          Pilih proyek Git di kiri untuk memantau status agent.
        </p>
      ) : telemetry && !telemetry.hasTmpDir && !telemetry.hasTelemetry ? (
        <p className="text-xs text-forest-muted">
          Belum ada telemetry OpenCode (.tmp/) di proyek ini.
        </p>
      ) : (
        <div className="grid min-h-0 min-w-0 flex-1 grid-cols-1 gap-3 overflow-x-hidden overflow-y-auto md:grid-cols-2 lg:-mr-3 lg:pr-1 lg:[scrollbar-gutter:stable]">
          {cards.map((card, i) => {
            const showActiveDetail =
              card.activeTaskId !== null ||
              card.activity !== "Standby" ||
              ["WORKING", "RETRYING", "WAITING_SUBAGENT", "WAITING_OPENCODE", "INTERRUPTED", "BLOCKED"].includes(
                card.displayState,
              );
            return (
              <div
                key={card.key}
                style={{ animationDelay: `${Math.min(i, 6) * 40}ms` }}
                className="task-row-in flex min-h-0 min-w-0 flex-col justify-center gap-1.5 rounded-[var(--radius-control)] border border-sand bg-cream/70 px-2.5 py-1.5 transition-colors hover:bg-sand/25"
              >
                <div className="flex min-w-0 items-center justify-between gap-1.5">
                  <span className="min-w-0 truncate text-xs font-semibold text-forest">
                    {card.title}
                  </span>
                  <StateBadge state={card.displayState} />
                </div>
                {showActiveDetail ? (
                  <div className="flex min-w-0 flex-col gap-0.5">
                    {card.activeTaskId ? (
                      <span className="inline-flex max-w-full shrink-0 items-center truncate self-start rounded-full bg-sand/70 px-1.5 py-0.5 font-mono text-xs text-forest">
                        {card.activeTaskId}
                      </span>
                    ) : null}
                    <p className="line-clamp-2 min-w-0 text-xs leading-snug text-forest-muted">
                      {card.activity}
                    </p>
                  </div>
                ) : null}
                <div className="border-t border-sand/70" />
                <div className="flex min-w-0 flex-col gap-0.5 text-xs text-forest-muted">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="shrink-0">Terakhir:</span>
                    <span className="min-w-0 truncate font-mono">
                      {card.lastTaskId ?? "belum ada"}
                    </span>
                    {card.lastVerdict ? <StateBadge state={card.lastVerdict} /> : null}
                  </div>
                  <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 tabular-nums">
                    <span className="shrink-0">{formatRelativeTime(card.lastFinishedAt)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="shrink-0">{formatDurationSec(card.lastDurationSec)}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className="inline-flex shrink-0 items-center gap-0.5"
                      title={`Retry ${card.lastRetryCount ?? "—"}`}
                    >
                      <RotateCw size={10} aria-hidden />
                      {card.lastRetryCount ?? "—"}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
