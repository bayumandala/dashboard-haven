import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import {
  extractTaskRuns,
  formatDurationSec,
  formatRelativeTime,
  parseLogLines,
  type ParsedLogRow,
  type TaskRunRow,
} from "../../lib/agentFormat";
import { cn } from "../../lib/cn";
import type { AgentTelemetryResponse } from "../../types/ipc";
import { StateBadge, type StateBadgeTone } from "./AgentStatusPanel";

type Mode = "log" | "history";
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
        "inline-flex min-h-9 items-center justify-center rounded-[var(--radius-control)] px-2 py-1 text-[11px] leading-tight transition-colors duration-150 motion-safe:active:scale-[0.97] lg:min-h-6",
        active
          ? "bg-sage-strong font-semibold text-cream"
          : "text-forest-muted hover:bg-sand/60 hover:text-forest",
      )}
    >
      {children}
    </button>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex gap-0.5 rounded-[var(--radius-control)] bg-sand/40 p-0.5"
    >
      {children}
    </div>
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
          <tr key={row.index} className="border-t border-sand/60">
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
          <tr key={row.taskFile} className="border-t border-sand/60">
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
  const [activeMode, setActiveMode] = useState<Mode>("log");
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
  const taskRuns = useMemo(
    () => extractTaskRuns(telemetry?.taskRuns),
    [telemetry?.taskRuns],
  );
  const logSource = telemetry?.activeLogSource ?? "none";
  const hasTmpDir = telemetry?.hasTmpDir ?? false;
  const hasTelemetry = telemetry?.hasTelemetry ?? false;

  useEffect(() => {
    if (!autoScroll || activeMode !== "log") return;
    const el = containerRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [autoScroll, activeMode, logView, onlyRelayEvents, telemetry?.logLines]);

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

  let emptyMessage: string | null = null;
  if (isError && !telemetry) {
    emptyMessage = "Gagal memuat log dan riwayat task.";
  } else if (!projectName) {
    emptyMessage = "Pilih proyek Git untuk melihat log dan riwayat task.";
  } else if (!telemetry && isLoading) {
    emptyMessage = "Memuat log dan riwayat task…";
  } else if (telemetry && !hasTmpDir && !hasTelemetry) {
    emptyMessage = "Belum ada folder .tmp/ pada proyek ini.";
  }

  let content: ReactNode;
  if (emptyMessage) {
    content = <p className="p-3 text-xs text-forest-muted">{emptyMessage}</p>;
  } else if (activeMode === "log" && logView === "table") {
    content =
      logRows.length === 0 ? (
        <p className="p-3 text-xs text-forest-muted">{logEmptyMessage}</p>
      ) : (
        <LogTable rows={logRows} />
      );
  } else if (activeMode === "log") {
    content =
      rawLines.length === 0 ? (
        <p className="p-3 text-xs text-forest-muted">{logEmptyMessage}</p>
      ) : (
        <pre className="p-2.5 font-mono text-[11px] leading-relaxed text-forest whitespace-pre-wrap break-words">
          {rawLines.join("\n")}
        </pre>
      );
  } else {
    content =
      taskRuns.length === 0 ? (
        <p className="p-3 text-xs text-forest-muted">
          Belum ada riwayat eksekusi di .tmp/task_runs.json.
        </p>
      ) : (
        <HistoryTable rows={taskRuns} />
      );
  }

  return (
    <Card compact className="flex h-full min-h-0 flex-col gap-2 overflow-hidden">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <Group label="Mode panel">
            <ToggleButton
              active={activeMode === "log"}
              onClick={() => setActiveMode("log")}
            >
              Log
            </ToggleButton>
            <ToggleButton
              active={activeMode === "history"}
              onClick={() => setActiveMode("history")}
            >
              Riwayat Task
            </ToggleButton>
          </Group>
          {activeMode === "log" ? (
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
          ) : null}
        </div>

        {activeMode === "log" ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <Group label="Tampilan log">
              <ToggleButton
                active={logView === "table"}
                onClick={() => setLogView("table")}
              >
                Tabel
              </ToggleButton>
              <ToggleButton active={logView === "raw"} onClick={() => setLogView("raw")}>
                Raw
              </ToggleButton>
            </Group>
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
              className="inline-flex min-h-9 items-center justify-center rounded-[var(--radius-control)] border border-[var(--color-control-border)] px-2 py-1 text-[11px] leading-tight text-forest transition-colors duration-150 hover:bg-sand/60 motion-safe:active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 lg:min-h-6"
            >
              {copied ? "Tersalin" : "Copy"}
            </button>
          </div>
        ) : null}
      </div>

      <div
        ref={containerRef}
        className="max-h-[420px] min-h-0 flex-1 overflow-y-auto rounded-[var(--radius-control)] border border-sand bg-cream/50 lg:max-h-none"
      >
        {content}
      </div>
    </Card>
  );
}
