import type { TimerSnapshot } from "../stores/timerStore";

export type { TimerSnapshot, TimerStatus } from "../stores/timerStore";
export type HydrateDecision = "idle" | "resume" | "keep-paused" | "finalize-completed";

export function remainingMs(s: TimerSnapshot, nowMs: number): number {
  if (s.status === "running" && s.endMs !== null) return Math.max(0, s.endMs - nowMs);
  if (s.status === "paused" && s.remainingMs !== null) return Math.max(0, s.remainingMs);
  if (s.status === "running" && s.remainingMs !== null) return Math.max(0, s.remainingMs);
  return Math.max(0, s.plannedMinutes * 60000);
}

export function formatMMSS(ms: number): string {
  const totalSeconds = Math.ceil(Math.max(0, ms) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function elapsedMinutes(s: TimerSnapshot, nowMs: number): number {
  const plannedMs = s.plannedMinutes * 60000;
  const elapsed = Math.round((plannedMs - remainingMs(s, nowMs)) / 60000);
  return Math.min(s.plannedMinutes, Math.max(0, elapsed));
}

export function hydrateDecision(s: TimerSnapshot | null, nowMs: number): HydrateDecision {
  if (s === null || s.status === "idle") return "idle";
  if (s.status === "paused") return "keep-paused";
  if (s.endMs !== null && s.endMs <= nowMs) return "finalize-completed";
  return "resume";
}
