import { invoke } from "@tauri-apps/api/core";
import { toast } from "sonner";
import { create } from "zustand";
import { newId } from "../db/id";
import { logSession } from "../db/repos/focusRepo";
import { getJson, getSetting, setJson } from "../db/repos/settingsRepo";
import { playChime } from "../features/timer/chime";
import { readPomodoroSettings } from "../features/timer/usePomodoroSettings";
import { nowIso } from "../lib/dates";
import { elapsedMinutes, hydrateDecision, remainingMs } from "../lib/timerMath";
import type { ID, IsoDateTime } from "../types/domain";
import type { TimerSyncPayload } from "../types/ipc";

export type TimerStatus = "idle" | "running" | "paused";
export type PomodoroMode = "pomodoro" | "short_break" | "long_break";

export interface TimerSnapshot {
  status: TimerStatus;
  sessionId: string | null;
  taskId: ID | null;
  label: string;
  plannedMinutes: number;
  startedAt: IsoDateTime | null;
  endMs: number | null;
  remainingMs: number | null;
  mode?: PomodoroMode;
  cycleCount?: number;
}

export interface TimerActions {
  start(o: { taskId: ID | null; label: string; minutes: number; mode?: PomodoroMode }): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  stop(): Promise<void>;
  reset(minutes: number): Promise<void>;
  setMode(mode: PomodoroMode, minutes: number): Promise<void>;
  togglePause(): Promise<void>;
  onFinished(sessionId: string): Promise<void>;
  hydrate(): Promise<void>;
}

export type TimerStoreState = TimerSnapshot & TimerActions;

export function idleSnapshot(
  plannedMinutes = 25,
  mode: PomodoroMode = "pomodoro",
  cycleCount = 0,
): TimerSnapshot {
  return {
    status: "idle",
    sessionId: null,
    taskId: null,
    label: "",
    plannedMinutes,
    startedAt: null,
    endMs: null,
    remainingMs: null,
    mode,
    cycleCount,
  };
}

function snapshotOf(s: TimerSnapshot): TimerSnapshot {
  return { ...s };
}

export function toSyncPayload(s: TimerSnapshot): TimerSyncPayload {
  return {
    status: s.status,
    sessionId: s.sessionId,
    endMs: s.endMs,
    remainingMs: s.remainingMs,
    label: s.label,
  };
}

async function defaultMinutes(): Promise<number> {
  try {
    const raw = await getSetting("timer.default_minutes");
    const parsed = raw ? Number.parseInt(raw, 10) : 25;
    return Number.isInteger(parsed) && parsed > 0 ? parsed : 25;
  } catch {
    return 25;
  }
}

async function persist(snapshot: TimerSnapshot): Promise<void> {
  await setJson("timer.state", snapshot);
  try {
    await invoke("timer_sync", { payload: toSyncPayload(snapshot) });
  } catch {
    // Rust coordinator unavailable (e.g. outside Tauri); DB snapshot already saved.
  }
}

export const useTimerStore = create<TimerStoreState>((set, get) => {
  const apply = async (snapshot: TimerSnapshot): Promise<void> => {
    set(snapshot);
    await persist(snapshot);
  };

  return {
    ...idleSnapshot(),
    start: async (o) => {
      if (get().status !== "idle") return;
      const now = Date.now();
      const snapshot: TimerSnapshot = {
        status: "running",
        sessionId: newId(),
        taskId: o.taskId,
        label: o.label,
        plannedMinutes: o.minutes,
        startedAt: new Date(now).toISOString(),
        endMs: now + o.minutes * 60000,
        remainingMs: null,
        mode: o.mode ?? get().mode ?? "pomodoro",
        cycleCount: get().cycleCount ?? 0,
      };
      await apply(snapshot);
    },
    pause: async () => {
      const current = snapshotOf(get());
      if (current.status !== "running") return;
      const snapshot: TimerSnapshot = {
        ...current,
        status: "paused",
        endMs: null,
        remainingMs: remainingMs(current, Date.now()),
      };
      await apply(snapshot);
    },
    resume: async () => {
      const current = snapshotOf(get());
      if (current.status !== "paused") return;
      const rem = current.remainingMs ?? current.plannedMinutes * 60000;
      const snapshot: TimerSnapshot = {
        ...current,
        status: "running",
        endMs: Date.now() + rem,
        remainingMs: null,
      };
      await apply(snapshot);
    },
    stop: async () => {
      const current = snapshotOf(get());
      if (current.status === "idle" || !current.sessionId || !current.startedAt) return;
      const mode = current.mode ?? "pomodoro";
      if (mode === "pomodoro") {
        const elapsed = elapsedMinutes(current, Date.now());
        if (elapsed >= 1) {
          await logSession({
            sessionId: current.sessionId,
            taskId: current.taskId,
            plannedMinutes: current.plannedMinutes,
            actualMinutes: elapsed,
            startedAt: current.startedAt,
            endedAt: nowIso(),
            completed: false,
          });
        }
      }
      await apply(idleSnapshot(current.plannedMinutes, mode, current.cycleCount ?? 0));
    },
    reset: async (minutes) => {
      const current = snapshotOf(get());
      const mode = current.mode ?? "pomodoro";
      await apply(idleSnapshot(minutes, mode, current.cycleCount ?? 0));
    },
    setMode: async (mode, minutes) => {
      const current = snapshotOf(get());
      await apply(idleSnapshot(minutes, mode, current.cycleCount ?? 0));
    },
    togglePause: async () => {
      const status = get().status;
      if (status === "running") await get().pause();
      else if (status === "paused") await get().resume();
    },
    onFinished: async (sessionId) => {
      const current = snapshotOf(get());
      if (current.status === "idle" || current.sessionId !== sessionId) return;
      if (!current.sessionId || !current.startedAt) return;
      const mode = current.mode ?? "pomodoro";
      if (mode === "pomodoro") {
        await logSession({
          sessionId: current.sessionId,
          taskId: current.taskId,
          plannedMinutes: current.plannedMinutes,
          actualMinutes: current.plannedMinutes,
          startedAt: current.startedAt,
          endedAt: current.endMs ? new Date(current.endMs).toISOString() : nowIso(),
          completed: true,
        });
      }
      const mute = await getSetting("timer.mute_chime").catch(() => "0");
      if (mute !== "1") playChime();
      const settings = await readPomodoroSettings();
      const prevCycle = current.cycleCount ?? 0;
      if (mode === "pomodoro") {
        const nextCycle = prevCycle + 1;
        const isLongBreak = nextCycle >= settings.cycles;
        const nextMode: PomodoroMode = isLongBreak ? "long_break" : "short_break";
        const nextMinutes = isLongBreak ? settings.longBreakMinutes : settings.shortBreakMinutes;
        toast.success(
          current.label ? `Sesi fokus selesai: ${current.label}` : "Sesi fokus selesai",
        );
        await apply(idleSnapshot(nextMinutes, nextMode, isLongBreak ? 0 : nextCycle));
      } else {
        toast.success(mode === "long_break" ? "Long break selesai" : "Short break selesai");
        await apply(idleSnapshot(settings.pomodoroMinutes, "pomodoro", prevCycle));
      }
    },
    hydrate: async () => {
      const saved = await getJson<TimerSnapshot | null>("timer.state", null);
      const now = Date.now();
      const decision = hydrateDecision(saved, now);
      if (decision === "idle") {
        const planned = saved?.plannedMinutes ?? (await defaultMinutes());
        await apply(idleSnapshot(planned));
        return;
      }
      if (!saved) return;
      if (decision === "finalize-completed") {
        if (saved.sessionId && saved.startedAt) {
          await logSession({
            sessionId: saved.sessionId,
            taskId: saved.taskId,
            plannedMinutes: saved.plannedMinutes,
            actualMinutes: saved.plannedMinutes,
            startedAt: saved.startedAt,
            endedAt: saved.endMs ? new Date(saved.endMs).toISOString() : nowIso(),
            completed: true,
          });
        }
        toast.success("Sesi fokus selesai saat aplikasi tertutup");
        await apply(idleSnapshot(saved.plannedMinutes));
        return;
      }
      await apply(snapshotOf(saved));
    },
  };
});
