import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { SectionHeader } from "../../components/ui/SectionHeader";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import {
  extractTaskRuns,
  formatDurationSec,
  formatRelativeTime,
  parseLogLines,
  type ParsedLogRow,
  type TaskRunRow,
} from "../../lib/agentFormat";
import { taskRunMatchesDate } from "../../lib/activityHeatmap";
import { cn } from "../../lib/cn";
import type { AgentTelemetryResponse } from "../../types/ipc";
import { StateBadge, type StateBadgeTone } from "./AgentStatusPanel";

type LogView = "table" | "raw";

const TAG_TONES: Record<ParsedLogRow["tag"], StateBadgeTone> = {
  RELAY_EVENT: "sage",
  ERR: "danger",
  OUT: "neutral",
  SYS: "warn",
};

const SOURCE_LABEL: Record<AgentTelemetryResponse["activeLogSource"], string> = {
  live_stream: "live_stream.log",
  last_run: "last_run.log",
  none: "Belum ada log",
};

function stateTone(value: string): StateBadgeTone {
  const v = value.toUpperCase();
  if (v === "PASS" || v === "OK" || v === "DONE" || v === "SUCCESS" || v.startsWith("READY_")) {
    return "sage";
  }
  if (v === "FAIL" || v === "REJECTED" || v === "TIMEOUT" || v.endsWith("ERROR")) {
    return "danger";
  }
  if (v === "BLOCKED" || v === "RETRYING" || v === "PARTIAL") {
    return "warn";
  }
  return "neutral";
}

const LOG_VIEW_OPTIONS = [
  { value: "table", label: "Tabel" },
  { value: "raw", label: "Raw" },
] as const;

function ToggleButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "pressable inline-flex min-h-9 items-center justify-center rounded-full border px-2.5 py-0.5 text-[11px] leading-tight transition-colors duration-150 lg:min-h-6",
        active
          ? "border-[#1E252E] bg-[#1E252E] font-medium text-[#F7F5F0]"
          : "border-sand bg-cream text-forest-muted hover:bg-sand/60 hover:text-forest",
      )}
    >
      {children}
    </button>
  );
}

const TH_CLASS =
  "sticky top-0 z-10 bg-cream px-2 py-1 text-left text-[10px] font-semibold text-forest-muted";
const TD_CLASS = "px-2 py-1 align-top";

function LogTable({ rows }: { rows: ParsedLogRow[] }) {
  return (
    <div className="overflow-x-auto">
    <table className="w-full border-collapse text-left text-[11px]">
      <thead>
        <tr>
          <th scope="col" className={cn(TH_CLASS, "w-8")}>
            #
          </th>
          <th scope="col" className={cn(TH_CLASS, "w-px whitespace-nowrap")}>
            Tag
          </th>
          <th scope="col" className={TH_CLASS}>
            Pesan
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.index} className="border-t border-sand/60 transition-colors hover:bg-sand/25">
            <td className={cn(TD_CLASS, "tabular-nums text-forest-muted")}>{row.index}</td>
            <td className={cn(TD_CLASS, "whitespace-nowrap")}>
              <StateBadge tone={TAG_TONES[row.tag]}>{row.tag}</StateBadge>
            </td>
            <td className={cn(TD_CLASS, "font-mono text-[11px] break-words text-forest")}>
              {row.message}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}

function HistoryTable({ rows }: { rows: TaskRunRow[] }) {
  return (
    <div className="overflow-x-auto">
    <table className="w-full border-collapse text-left text-[11px]">
      <thead>
        <tr>
          <th scope="col" className={TH_CLASS}>
            Task
          </th>
          <th scope="col" className={cn(TH_CLASS, "w-px whitespace-nowrap")}>
            Status
          </th>
          <th scope="col" className={cn(TH_CLASS, "w-px whitespace-nowrap")}>
            Relay
          </th>
          <th scope="col" className={cn(TH_CLASS, "w-px whitespace-nowrap")}>
            Durasi
          </th>
          <th scope="col" className={cn(TH_CLASS, "w-px whitespace-nowrap")}>
            File
          </th>
          <th scope="col" className={cn(TH_CLASS, "w-px whitespace-nowrap")}>
            Waktu
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.taskFile} className="border-t border-sand/60 transition-colors hover:bg-sand/25">
            <td className={cn(TD_CLASS, "break-words font-mono text-forest")} title={row.taskFile}>
              {row.taskName}
            </td>
            <td className={cn(TD_CLASS, "whitespace-nowrap")}>
              <StateBadge tone={stateTone(row.status)}>{row.status}</StateBadge>
            </td>
            <td className={cn(TD_CLASS, "whitespace-nowrap")}>
              <StateBadge tone={stateTone(row.relayStatus)}>{row.relayStatus}</StateBadge>
            </td>
            <td className={cn(TD_CLASS, "whitespace-nowrap tabular-nums text-forest-muted")}>
              {formatDurationSec(row.durationSec)}
            </td>
            <td className={cn(TD_CLASS, "whitespace-nowrap tabular-nums text-forest-muted")}>
              {row.gitDeltaCount}
            </td>
            <td className={cn(TD_CLASS, "whitespace-nowrap text-forest-muted")}>
              {formatRelativeTime(row.finishedAt ?? row.startedAt)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}

function panelEmptyMessage({
  projectName,
  telemetry,
  isLoading,
  isError = false,
}: {
  projectName: string | null;
  telemetry: AgentTelemetryResponse | undefined;
  isLoading: boolean;
  isError?: boolean;
}): string | null {
  if (isError && !telemetry) {
    return "Gagal memuat log dan riwayat task.";
  }
  if (!projectName) {
    return "Pilih proyek Git untuk melihat log dan riwayat task.";
  }
  if (!telemetry && isLoading) {
    return "Memuat log dan riwayat task…";
  }
  if (telemetry && !telemetry.hasTmpDir && !telemetry.hasTelemetry) {
    return "Belum ada folder .tmp/ pada proyek ini.";
  }
  return null;
}

export function AgentLogPanel({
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
  const [logView, setLogView] = useState<LogView>("table");
  const [onlyRelayEvents, setOnlyRelayEvents] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const [copied, setCopied] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const copiedTimer = useRef<number | null>(null);

  const logRows = useMemo(
    () => parseLogLines(telemetry?.logLines ?? [], onlyRelayEvents),
    [telemetry?.logLines, onlyRelayEvents],
  );
  const rawLines = useMemo(() => logRows.map((row) => row.raw), [logRows]);
  const logSource = telemetry?.activeLogSource ?? "none";

  useEffect(() => {
    if (!autoScroll) return;
    const el = containerRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [autoScroll, logView, onlyRelayEvents, telemetry?.logLines]);

  useEffect(
    () => () => {
      if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
    },
    [],
  );

  const copyLogs = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(rawLines.join("\n"));
      setCopied(true);
      if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Gagal menyalin log");
    }
  };

  const logEmptyMessage = onlyRelayEvents
    ? "Belum ada baris [RELAY_EVENT]."
    : "Belum ada baris log.";

  const emptyMessage = panelEmptyMessage({ projectName, telemetry, isLoading, isError });

  const logContent =
    logView === "table" ? (
      logRows.length === 0 ? (
        <p className="p-3 text-xs text-forest-muted">{logEmptyMessage}</p>
      ) : (
        <LogTable rows={logRows} />
      )
    ) : rawLines.length === 0 ? (
      <p className="p-3 text-xs text-forest-muted">{logEmptyMessage}</p>
    ) : (
      <pre className="p-2.5 font-mono text-[11px] leading-relaxed text-forest whitespace-pre-wrap break-words">
        {rawLines.join("\n")}
      </pre>
    );

  return (
    <Card compact className="flex h-full min-h-0 flex-col gap-2 overflow-hidden">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <h3 className="shrink-0 text-xs font-semibold tracking-wider text-forest uppercase">
                  Log
                </h3>
                <Badge
              variant={logSource === "live_stream" ? "category" : "med"}
              className={cn(
                "text-[10px]",
                logSource === "live_stream" && "font-mono",
                logSource === "none" && "text-forest-muted",
              )}
            >
              {SOURCE_LABEL[logSource]}
                </Badge>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
            <SegmentedControl
              aria-label="Tampilan log"
              size="xs"
              value={logView}
              options={LOG_VIEW_OPTIONS}
              onValueChange={setLogView}
            />
            <ToggleButton
              active={onlyRelayEvents}
              onClick={() => setOnlyRelayEvents((value) => !value)}
            >
              [RELAY_EVENT]
            </ToggleButton>
            <ToggleButton active={autoScroll} onClick={() => setAutoScroll((value) => !value)}>
              Auto-scroll
            </ToggleButton>
            <button
              type="button"
              onClick={() => void copyLogs()}
              disabled={rawLines.length === 0}
              className="pressable inline-flex min-h-9 items-center justify-center rounded-full border border-[var(--color-control-border)] bg-cream px-2.5 py-0.5 text-[11px] leading-tight text-forest transition-colors duration-150 hover:bg-sand/60 disabled:cursor-not-allowed disabled:opacity-50 lg:min-h-6"
            >
              {copied ? "Tersalin" : "Copy"}
            </button>
              </div>
            </div>
            <div
              ref={containerRef}
              className="max-h-[420px] min-h-0 flex-1 overflow-y-auto lg:-mr-3 lg:pr-1 lg:[scrollbar-gutter:stable] rounded-[var(--radius-control)] border border-sand bg-cream/50 lg:max-h-none"
            >
              {emptyMessage ? (
                <p className="p-3 text-xs text-forest-muted">{emptyMessage}</p>
              ) : (
                logContent
              )}
            </div>
    </Card>
  );
}

export function AgentHistoryPanel({
  projectName,
  telemetry,
  isLoading,
  isError = false,
  selectedDate = null,
  onClearDate,
}: {
  projectName: string | null;
  telemetry: AgentTelemetryResponse | undefined;
  isLoading: boolean;
  isError?: boolean;
  selectedDate?: string | null;
  onClearDate?: () => void;
}) {
  const taskRuns = useMemo(
    () => extractTaskRuns(telemetry?.taskRuns),
    [telemetry?.taskRuns],
  );
  const filteredTaskRuns = useMemo(
    () => taskRuns.filter((row) => taskRunMatchesDate(row, selectedDate)),
    [taskRuns, selectedDate],
  );
  const emptyMessage = panelEmptyMessage({ projectName, telemetry, isLoading, isError });

  return (
    <Card compact className="flex h-full min-h-0 flex-col gap-2 overflow-hidden">
      <SectionHeader
        title="Riwayat task"
        right={
          selectedDate ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-sand bg-cream px-2 py-0.5 text-[10px] text-forest-muted">
              <span className="tabular-nums">Filter: {selectedDate}</span>
              <button
                type="button"
                aria-label="Hapus filter tanggal"
                onClick={() => onClearDate?.()}
                className="pressable inline-flex h-4 w-4 items-center justify-center rounded-full leading-none hover:bg-sand/60 hover:text-forest"
              >
                ×
              </button>
            </span>
          ) : undefined
        }
      />
      <div className="max-h-[420px] min-h-0 flex-1 overflow-y-auto lg:-mr-3 lg:pr-1 lg:[scrollbar-gutter:stable] rounded-[var(--radius-control)] border border-sand bg-cream/50 lg:max-h-none">
        {emptyMessage ? (
          <p className="p-3 text-xs text-forest-muted">{emptyMessage}</p>
        ) : filteredTaskRuns.length === 0 ? (
          <p className="p-3 text-xs text-forest-muted">
            {selectedDate
              ? `Tidak ada task pada proyek ini di tanggal ${selectedDate}.`
              : "Belum ada riwayat eksekusi di .tmp/task_runs.json."}
          </p>
        ) : (
          <HistoryTable rows={filteredTaskRuns} />
        )}
      </div>
    </Card>
  );
}
