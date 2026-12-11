import { useQuery } from "@tanstack/react-query";
import { qk } from "../../app/queryClient";
import { getSetting } from "../../db/repos/settingsRepo";

export const POMODORO_SETTING_KEYS = {
  pomodoro: "timer.default_minutes",
  shortBreak: "timer.short_break_minutes",
  longBreak: "timer.long_break_minutes",
  cycles: "timer.cycles_before_long_break",
} as const;

export interface PomodoroSettings {
  pomodoroMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  cycles: number;
}

export const DEFAULT_POMODORO_SETTINGS: PomodoroSettings = {
  pomodoroMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  cycles: 4,
};

function parsePositiveInt(raw: string | null | undefined, fallback: number, max: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isInteger(parsed) || parsed < 1) return fallback;
  return Math.min(max, parsed);
}

export async function readPomodoroSettings(): Promise<PomodoroSettings> {
  try {
    const [p, s, l, c] = await Promise.all([
      getSetting(POMODORO_SETTING_KEYS.pomodoro),
      getSetting(POMODORO_SETTING_KEYS.shortBreak),
      getSetting(POMODORO_SETTING_KEYS.longBreak),
      getSetting(POMODORO_SETTING_KEYS.cycles),
    ]);
    return {
      pomodoroMinutes: parsePositiveInt(p, DEFAULT_POMODORO_SETTINGS.pomodoroMinutes, 120),
      shortBreakMinutes: parsePositiveInt(s, DEFAULT_POMODORO_SETTINGS.shortBreakMinutes, 60),
      longBreakMinutes: parsePositiveInt(l, DEFAULT_POMODORO_SETTINGS.longBreakMinutes, 90),
      cycles: parsePositiveInt(c, DEFAULT_POMODORO_SETTINGS.cycles, 12),
    };
  } catch {
    return DEFAULT_POMODORO_SETTINGS;
  }
}

export function usePomodoroSettings(): PomodoroSettings {
  const { data: p } = useQuery({
    queryKey: qk.setting(POMODORO_SETTING_KEYS.pomodoro),
    queryFn: () => getSetting(POMODORO_SETTING_KEYS.pomodoro),
  });
  const { data: s } = useQuery({
    queryKey: qk.setting(POMODORO_SETTING_KEYS.shortBreak),
    queryFn: () => getSetting(POMODORO_SETTING_KEYS.shortBreak),
  });
  const { data: l } = useQuery({
    queryKey: qk.setting(POMODORO_SETTING_KEYS.longBreak),
    queryFn: () => getSetting(POMODORO_SETTING_KEYS.longBreak),
  });
  const { data: c } = useQuery({
    queryKey: qk.setting(POMODORO_SETTING_KEYS.cycles),
    queryFn: () => getSetting(POMODORO_SETTING_KEYS.cycles),
  });

  return {
    pomodoroMinutes: parsePositiveInt(p, DEFAULT_POMODORO_SETTINGS.pomodoroMinutes, 120),
    shortBreakMinutes: parsePositiveInt(s, DEFAULT_POMODORO_SETTINGS.shortBreakMinutes, 60),
    longBreakMinutes: parsePositiveInt(l, DEFAULT_POMODORO_SETTINGS.longBreakMinutes, 90),
    cycles: parsePositiveInt(c, DEFAULT_POMODORO_SETTINGS.cycles, 12),
  };
}
