import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Pause, RotateCcw, Timer } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/Popover";
import { formatMMSS, remainingMs } from "../../lib/timerMath";
import { cn } from "../../lib/cn";
import { useTimerStore, type PomodoroMode } from "../../stores/timerStore";
import { primeAudio } from "./chime";
import { usePomodoroSettings } from "./usePomodoroSettings";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/Tooltip";

function truncateLabel(label: string, max = 18): string {
  return label.length > max ? `${label.slice(0, max)}…` : label;
}

const MODE_OPTIONS: readonly { id: PomodoroMode; line1: string; line2?: string }[] = [
  { id: "pomodoro", line1: "Fokus" },
  { id: "short_break", line1: "Jeda", line2: "singkat" },
  { id: "long_break", line1: "Jeda", line2: "panjang" },
];

const MODE_THEME: Record<PomodoroMode, { timer: string; button: string }> = {
  pomodoro: {
    timer: "text-timer-pomodoro-text",
    button: "bg-timer-pomodoro text-cream hover:bg-timer-pomodoro/90 active:bg-timer-pomodoro/80",
  },
  short_break: {
    timer: "text-timer-short-text",
    button: "bg-timer-short text-forest hover:bg-timer-short/90 active:bg-timer-short/80",
  },
  long_break: {
    timer: "text-sage-soft",
    button: "bg-sage text-forest hover:bg-sage/90 active:bg-sage/80",
  },
};

export function TimerPill({ expanded = false, task }: { expanded?: boolean; task?: { id: string; title: string } } = {}) {
  const status = useTimerStore((s) => s.status);
  const label = useTimerStore((s) => s.label);
  const plannedMinutes = useTimerStore((s) => s.plannedMinutes);
  const endMs = useTimerStore((s) => s.endMs);
  const storedRemainingMs = useTimerStore((s) => s.remainingMs);
  const mode = useTimerStore((s) => s.mode ?? "pomodoro");
  const cycleCount = useTimerStore((s) => s.cycleCount ?? 0);
  const start = useTimerStore((s) => s.start);
  const pause = useTimerStore((s) => s.pause);
  const resume = useTimerStore((s) => s.resume);
  const stop = useTimerStore(s => s.stop);
  const reset = useTimerStore((s) => s.reset);
  const setMode = useTimerStore((s) => s.setMode);

  const settings = usePomodoroSettings();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [open, setOpen] = useState(false);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const minutesForMode = (m: PomodoroMode): number => {
    if (m === "short_break") return settings.shortBreakMinutes;
    if (m === "long_break") return settings.longBreakMinutes;
    return settings.pomodoroMinutes;
  };

  useEffect(() => {
    if (status !== "running") return;
    setNowMs(Date.now());
    const id = setInterval(() => {
      if (document.visibilityState === "visible") setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, [status]);

  const activeMinutes = status === "idle" ? minutesForMode(mode) : plannedMinutes;
  const snapshot = {
    status,
    sessionId: null,
    taskId: null,
    label,
    plannedMinutes: activeMinutes,
    startedAt: null,
    endMs,
    remainingMs: storedRemainingMs,
    mode,
    cycleCount,
  };
  const remaining = remainingMs(snapshot, nowMs);
  const displayMs = status === "idle" ? activeMinutes * 60000 : remaining;
  const totalSeconds = Math.ceil(displayMs / 1000);
  const accessibleLabel =
    status === "running"
      ? `Timer fokus, sisa ${Math.floor(totalSeconds / 60)} menit ${totalSeconds % 60} detik`
      : status === "paused"
        ? `Timer fokus jeda, sisa ${Math.floor(totalSeconds / 60)} menit ${totalSeconds % 60} detik`
        : "Timer fokus";

  const pillClass = cn(
    "inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-control)] px-3 text-sm transition-colors",
    status === "running"
      ? MODE_THEME[mode].button
      : status === "paused"
        ? "bg-sand text-forest hover:bg-sand/80"
        : "bg-sand/70 text-forest hover:bg-sand",
  );

  const modeDefaultLabel =
    mode === "short_break"
      ? "Jeda singkat"
      : mode === "long_break"
        ? "Jeda panjang"
        : "Sesi fokus";

  function handlePrimaryAction(): void {
    if (status === "idle") {
      primeAudio();
      void start({
        taskId: mode === "pomodoro" ? task?.id ?? null : null,
        label: mode === "pomodoro" ? task?.title ?? modeDefaultLabel : modeDefaultLabel,
        minutes: activeMinutes,
        mode,
      });
    } else if (status === "running") {
      void pause();
    } else {
      void resume();
    }
  }

  function handleReset(): void {
    void reset(minutesForMode(mode));
  }

  function handleSelectMode(nextMode: PomodoroMode): void {
    void setMode(nextMode, minutesForMode(nextMode));
  }

  function handleTabKeyDown(e: KeyboardEvent<HTMLDivElement>): void {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const currentIndex = MODE_OPTIONS.findIndex((o) => o.id === mode);
    const delta = e.key === "ArrowRight" ? 1 : -1;
    const nextIndex = (currentIndex + delta + MODE_OPTIONS.length) % MODE_OPTIONS.length;
    const nextMode = MODE_OPTIONS[nextIndex].id;
    handleSelectMode(nextMode);
    tabRefs.current[nextIndex]?.focus();
  }

  const progress = Math.max(0, Math.min(100, 100 - displayMs / Math.max(1, activeMinutes * 600)));
  if (expanded) return <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-4">
    <span className="text-sm text-forest-muted">{status === "idle" ? modeDefaultLabel : label}</span>
    <span role="timer" className="font-display text-6xl font-bold tracking-tight tabular-nums">{formatMMSS(displayMs)}</span>
    <div className="haven-progress w-full"><div style={{width: progress + "%"}}/></div>
    <div className="flex gap-3">
      <button className="rounded-xl bg-sage px-5 py-3 font-semibold" onClick={handlePrimaryAction}>{status === "running" ? "Jeda" : status === "paused" ? "Lanjut" : "Mulai"}</button>
      {status !== "idle" && <button className="rounded-xl bg-sand-soft px-4" onClick={() => void stop()}>Akhiri sesi</button>}
    </div>
  </div>;
  return (
    <span aria-live="off">
      <Tooltip>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <TooltipTrigger asChild>
          <button type="button" className={cn(pillClass, "relative overflow-hidden")} aria-label={accessibleLabel}>
            <span aria-hidden className="absolute bottom-0 left-0 h-0.5 bg-current opacity-60" style={{width: progress + "%"}}/>
            {status === "paused" ? (
              <Pause size={16} aria-hidden />
            ) : (
              <Timer size={16} aria-hidden />
            )}
            <span className="tabular-nums">{formatMMSS(displayMs)}</span>
            {status !== "idle" && label ? (
              <span className="hidden max-w-24 truncate 2xl:inline">{truncateLabel(label)}</span>
            ) : null}
          </button>
          </TooltipTrigger>
        </PopoverTrigger>
        <PopoverContent
          className="aspect-square w-64 border-2 border-forest bg-forest p-4 text-cream"
          align="end"
        >
          <div className="flex h-full flex-col items-center justify-between">
            <div
              role="tablist"
              aria-label="Mode Focus"
              onKeyDown={handleTabKeyDown}
              className="grid w-full grid-cols-3 gap-1 rounded-full bg-cream/15 p-1"
            >
              {MODE_OPTIONS.map((option, index) => {
                const active = mode === option.id;
                return (
                  <button
                    key={option.id}
                    ref={(el) => {
                      tabRefs.current[index] = el;
                    }}
                    type="button"
                    role="tab"
                    tabIndex={active ? 0 : -1}
                    aria-selected={active}
                    onClick={() => handleSelectMode(option.id)}
                    className={cn(
                      "flex flex-col items-center justify-center rounded-full px-2 py-1.5 text-center text-xs leading-tight transition-colors",
                      active
                        ? "bg-cream font-semibold text-forest shadow-xs"
                        : "font-medium text-cream/80 hover:text-cream",
                    )}
                  >
                    <span>{option.line1}</span>
                    {option.line2 ? <span>{option.line2}</span> : null}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col items-center gap-0.5 py-1">
              <span
                className={cn(
                  "font-display text-4xl font-bold tracking-tight tabular-nums",
                  MODE_THEME[mode].timer,
                )}
              >
                {formatMMSS(displayMs)}
              </span>
              <span className="text-xs text-cream/75">
                {status !== "idle" && label ? label : `Siklus ${Math.min(cycleCount + 1, settings.cycles)}/${settings.cycles}`}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrimaryAction}
                className={cn(
                  "inline-flex h-10 min-w-28 items-center justify-center rounded-full px-7 font-display text-sm font-bold tracking-wider uppercase shadow-xs transition-colors",
                  MODE_THEME[mode].button,
                )}
              >
                {status === "running" ? "Jeda" : status === "paused" ? "Lanjut" : "Mulai"}
              </button>
              <button
                type="button"
                onClick={handleReset}
                aria-label="Reset timer"
                title="Reset"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-cream/30 bg-cream/10 text-cream transition-colors hover:bg-cream/20 active:bg-cream/25"
              >
                <RotateCcw size={16} aria-hidden />
              </button>
            </div>
          </div>
        </PopoverContent>
      </Popover>
      <TooltipContent side="bottom">Pomodoro</TooltipContent>
      </Tooltip>
    </span>
  );
}
