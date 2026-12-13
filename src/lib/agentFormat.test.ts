import { describe, expect, it } from "vitest";
import {
  extractAgentCards,
  extractTaskRuns,
  formatCompactTokens,
  formatDurationSec,
  formatRelativeTime,
  formatUsd,
  parseLogLines,
} from "./agentFormat";
import type { AgentTelemetryResponse } from "../types/ipc";

function telemetry(
  partial: Partial<AgentTelemetryResponse>,
): AgentTelemetryResponse {
  return {
    hasTmpDir: true,
    hasTelemetry: true,
    isRunning: false,
    isStale: false,
    staleReason: null,
    agentStates: null,
    liveStatus: null,
    taskRuns: null,
    activeLogSource: "none",
    logLines: [],
    ...partial,
  };
}

describe("formatCompactTokens", () => {
  it("formats tokens compactly", () => {
    expect(formatCompactTokens(0)).toBe("0");
    expect(formatCompactTokens(950)).toBe("950");
    expect(formatCompactTokens(12500)).toBe("12.5K");
    expect(formatCompactTokens(1_250_000)).toBe("1.25M");
    expect(formatCompactTokens(1_500_000_000)).toBe("1.5B");
  });
});

describe("formatUsd", () => {
  it("formats USD costs", () => {
    expect(formatUsd(0)).toBe("$0.00");
    expect(formatUsd(0.0042)).toBe("$0.0042");
    expect(formatUsd(1.25)).toBe("$1.25");
    expect(formatUsd(0.01)).toBe("$0.01");
  });
});

describe("formatDurationSec", () => {
  it("formats durations", () => {
    expect(formatDurationSec(null)).toBe("—");
    expect(formatDurationSec(undefined)).toBe("—");
    expect(formatDurationSec(Number.NaN)).toBe("—");
    expect(formatDurationSec(12.3)).toBe("12.3 dtk");
    expect(formatDurationSec(135)).toBe("2m 15d");
  });
});

describe("formatRelativeTime", () => {
  const now = Date.parse("2026-12-13T12:00:00Z");

  it("formats relative times", () => {
    expect(formatRelativeTime(null, now)).toBe("—");
    expect(formatRelativeTime("", now)).toBe("—");
    expect(formatRelativeTime("tidak-valid", now)).toBe("—");
    expect(formatRelativeTime(now - 2_000, now)).toBe("baru saja");
    expect(formatRelativeTime(now - 30_000, now)).toBe("30 dtk lalu");
    expect(formatRelativeTime(now - 5 * 60_000, now)).toBe("5 mnt lalu");
    expect(formatRelativeTime(now - 2 * 3_600_000, now)).toBe("2 jam lalu");
    expect(formatRelativeTime(now - 3 * 86_400_000, now)).toBe("3 hr lalu");
    expect(formatRelativeTime(new Date(now - 30_000).toISOString(), now)).toBe("30 dtk lalu");
  });
});

describe("parseLogLines", () => {
  const lines = [
    "[OUT] hello world",
    "[ERR] something broke",
    "[OUT] [RELAY_EVENT] step=code",
    "plain sys line",
  ];

  it("parses tags and strips prefixes", () => {
    const rows = parseLogLines(lines);
    expect(rows).toHaveLength(4);
    expect(rows[0]).toMatchObject({ index: 1, tag: "OUT", message: "hello world", isRelayEvent: false });
    expect(rows[1]).toMatchObject({ index: 2, tag: "ERR", message: "something broke", isRelayEvent: false });
    expect(rows[2]).toMatchObject({ index: 3, tag: "RELAY_EVENT", message: "step=code", isRelayEvent: true });
    expect(rows[2].raw).toBe("[OUT] [RELAY_EVENT] step=code");
    expect(rows[3]).toMatchObject({ index: 4, tag: "SYS", message: "plain sys line", isRelayEvent: false });
  });

  it("filters only relay events preserving index", () => {
    const rows = parseLogLines(lines, true);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ index: 3, isRelayEvent: true });
  });
});

describe("extractAgentCards", () => {
  it("returns 4 STANDBY defaults for empty telemetry", () => {
    const cards = extractAgentCards(null);
    expect(cards.map((c) => c.key)).toEqual([
      "relay",
      "worker-coder",
      "worker-tester",
      "agy-neon",
    ]);
    expect(cards.every((c) => c.displayState === "STANDBY")).toBe(true);
    expect(extractAgentCards(undefined)).toHaveLength(4);
  });

  it("applies Stale Guard INTERRUPTED override", () => {
    const cards = extractAgentCards(
      telemetry({
        isStale: true,
        agentStates: {
          agents: {
            relay: {
              state: "WAITING_SUBAGENT",
              active_task_id: "T49_agent_ipc_and_hooks",
              current_activity: "menunggu worker",
              current_retry: 1,
              elapsed_sec: 42,
            },
            "worker-coder": { state: "STANDBY", current_activity: "Standby" },
            extra: { state: "WORKING", active_task_id: "T50_x" },
          },
        },
      }),
    );
    const relay = cards[0];
    expect(relay.displayState).toBe("INTERRUPTED");
    expect(relay.activity).toBe(
      "Terhenti mendadak saat mengerjakan T49_agent_ipc_and_hooks.",
    );
    expect(relay.activeTaskId).toBe("T49_agent_ipc_and_hooks");
    expect(cards[1].displayState).toBe("STANDBY");
    expect(cards.map((c) => c.key)).toContain("extra");
    expect(cards[4].displayState).toBe("INTERRUPTED");
  });
});

describe("extractTaskRuns", () => {
  it("maps and sorts descending by finishedAt/startedAt", () => {
    const rows = extractTaskRuns({
      ".tasks/49_agent_ipc_and_hooks.md": {
        task_id: "T49_agent_ipc_and_hooks",
        status: "PASS",
        relay_status: "PASS",
        duration_sec: 12.5,
        git_delta_count: 3,
        finished_at: "2026-12-13T10:00:00Z",
        started_at: "2026-12-13T09:00:00Z",
      },
      ".tasks/50_agent_row1.md": {
        status: "FAIL",
        relay_status: "FAIL",
        duration_sec: null,
        git_delta_count: 0,
        started_at: "2026-12-13T11:00:00Z",
      },
      ".tasks/48_rust.md": {
        task_id: "T48",
        verdict: "PASS",
        finished_at: "2026-12-12T10:00:00Z",
      },
    });

    expect(rows.map((r) => r.taskFile)).toEqual([
      ".tasks/50_agent_row1.md",
      ".tasks/49_agent_ipc_and_hooks.md",
      ".tasks/48_rust.md",
    ]);
    expect(rows[1]).toMatchObject({
      taskName: "T49_agent_ipc_and_hooks",
      status: "PASS",
      relayStatus: "PASS",
      durationSec: 12.5,
      gitDeltaCount: 3,
      finishedAt: "2026-12-13T10:00:00Z",
    });
    expect(rows[0].taskName).toBe("50_agent_row1");
    expect(rows[0].finishedAt).toBeNull();
    expect(extractTaskRuns(null)).toEqual([]);
    expect(extractTaskRuns(undefined)).toEqual([]);
  });
});
