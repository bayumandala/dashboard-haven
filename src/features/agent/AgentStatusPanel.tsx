import type { ReactNode } from "react";
import { Card } from "../../components/ui/Card";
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
        "inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium",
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
  const dense = cards.length <= 4;

  return (
    <Card compact className="flex h-full min-h-0 flex-col gap-1.5 overflow-hidden">
      <div className="flex min-w-0 items-center gap-2">
        <h2 className="font-display shrink-0 text-sm font-semibold text-forest">Status Agent</h2>
        {projectName ? (
          <span className="min-w-0 flex-1 truncate text-[11px] text-forest-muted">
            · {projectName}
          </span>
        ) : (
          <span className="flex-1" />
        )}
        <StateBadge state={pipelineState(telemetry)} />
      </div>

      {telemetry?.isStale ? (
        <p className="truncate rounded-[var(--radius-control)] bg-warn-soft px-2 py-1 text-[11px] font-medium text-warn-text">
          Stale Guard: {telemetry.staleReason ?? "telemetry berhenti diperbarui"}
        </p>
      ) : null}

      {isError && !telemetry ? (
        <p className="text-xs text-danger">Gagal memuat status agent.</p>
      ) : isLoading && !telemetry ? (
        <p className="text-xs text-forest-muted">Memuat status agent…</p>
      ) : !projectName ? (
        <p className="text-xs text-forest-muted">
          Pilih proyek Git di kiri untuk memantau status agent.
        </p>
      ) : telemetry && !telemetry.hasTmpDir && !telemetry.hasTelemetry ? (
        <p className="text-xs text-forest-muted">
          Belum ada telemetry OpenCode (.tmp/) di proyek ini.
        </p>
      ) : (
        <div
          className={
            dense
              ? "grid flex-1 min-h-0 grid-rows-4 gap-1.5 overflow-y-auto pr-0.5"
              : "flex flex-1 min-h-0 flex-col gap-1.5 overflow-y-auto pr-0.5"
          }
        >
          {cards.map((card) => (
            <div
              key={card.key}
              className="flex min-h-0 flex-col justify-center gap-0.5 rounded-[var(--radius-control)] border border-sand bg-cream/70 px-2.5 py-1.5"
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="shrink-0 text-xs font-semibold text-forest">{card.title}</span>
                <StateBadge state={card.displayState} />
                <span className="shrink-0 font-mono text-[10px] text-forest-muted">
                  {card.activeTaskId ?? "—"}
                </span>
                <span className="min-w-0 truncate text-[11px] text-forest-muted">
                  {card.activity}
                </span>
              </div>
              <div className="flex min-w-0 items-center gap-1.5 text-[10px] text-forest-muted">
                <span className="shrink-0">Terakhir:</span>
                <span className="min-w-0 truncate font-mono">
                  {card.lastTaskId ?? "belum ada"}
                </span>
                {card.lastVerdict ? <StateBadge state={card.lastVerdict} /> : null}
                <span className="ml-auto shrink-0 whitespace-nowrap tabular-nums">
                  {formatRelativeTime(card.lastFinishedAt)} ·{" "}
                  {formatDurationSec(card.lastDurationSec)} · retry {card.lastRetryCount ?? "—"}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
