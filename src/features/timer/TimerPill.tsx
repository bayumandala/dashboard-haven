import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Pause, Timer } from "lucide-react";
import { qk } from "../../app/queryClient";
import { Button } from "../../components/ui/Button";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/Popover";
import { getSetting } from "../../db/repos/settingsRepo";
import { formatMMSS, remainingMs } from "../../lib/timerMath";
import { cn } from "../../lib/cn";
import { useTimerStore } from "../../stores/timerStore";
import { StartTimerPopover } from "./StartTimerPopover";

function truncateLabel(label: string, max = 18): string {
  return label.length > max ? `${label.slice(0, max)}…` : label;
}

export function TimerPill() {
  const status = useTimerStore((s) => s.status);
  const label = useTimerStore((s) => s.label);
  const plannedMinutes = useTimerStore((s) => s.plannedMinutes);
  const endMs = useTimerStore((s) => s.endMs);
  const storedRemainingMs = useTimerStore((s) => s.remainingMs);
  const pause = useTimerStore((s) => s.pause);
  const resume = useTimerStore((s) => s.resume);
  const stop = useTimerStore((s) => s.stop);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [controlsOpen, setControlsOpen] = useState(false);

  const { data: defaultRaw } = useQuery({
    queryKey: qk.setting("timer.default_minutes"),
    queryFn: () => getSetting("timer.default_minutes"),
  });
  const parsedDefault = defaultRaw ? Number.parseInt(defaultRaw, 10) : NaN;
  const idleMinutes =
    Number.isInteger(parsedDefault) && parsedDefault > 0 ? parsedDefault : plannedMinutes;

  useEffect(() => {
    if (status !== "running") return;
    setNowMs(Date.now());
    const id = setInterval(() => {
      if (document.visibilityState === "visible") setNowMs(Date.now());
    }, 250);
    return () => clearInterval(id);
  }, [status]);

  const snapshot = {
    status,
    sessionId: null,
    taskId: null,
    label,
    plannedMinutes,
    startedAt: null,
    endMs,
    remainingMs: storedRemainingMs,
  };
  const remaining = remainingMs(snapshot, nowMs);
  const displayMs = status === "idle" ? idleMinutes * 60000 : remaining;
  const totalSeconds = Math.ceil(displayMs / 1000);
  const accessibleLabel =
    status === "running"
      ? `Timer fokus, sisa ${Math.floor(totalSeconds / 60)} menit ${totalSeconds % 60} detik`
      : status === "paused"
        ? `Timer fokus jeda, sisa ${Math.floor(totalSeconds / 60)} menit ${totalSeconds % 60} detik`
        : "Timer fokus";

  const pillClass = cn(
    "inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-control)] px-3 text-sm text-forest",
    status === "running" && "bg-sage hover:bg-sage/90",
    status === "paused" && "bg-sand hover:bg-sand/80",
    status === "idle" && "bg-sand/70 hover:bg-sand",
  );

  const inner = (
    <>
      {status === "paused" ? (
        <Pause size={16} aria-hidden />
      ) : (
        <Timer size={16} aria-hidden />
      )}
      <span className="tabular-nums">{formatMMSS(displayMs)}</span>
      {status !== "idle" && label ? (
        <span className="max-w-32 truncate">{truncateLabel(label)}</span>
      ) : null}
    </>
  );

  if (status === "idle") {
    return (
      <span aria-live="off">
        <StartTimerPopover taskId={null} label="Sesi fokus">
          <button type="button" className={pillClass} aria-label={accessibleLabel} title="Mulai fokus">
            {inner}
          </button>
        </StartTimerPopover>
      </span>
    );
  }

  return (
    <span aria-live="off">
      <Popover open={controlsOpen} onOpenChange={setControlsOpen}>
        <PopoverTrigger asChild>
          <button type="button" className={pillClass} aria-label={accessibleLabel}>
            {inner}
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-56">
          <p className="mb-3 truncate text-sm font-medium text-forest" title={label}>
            {label || "Sesi fokus"}
          </p>
          <div className="flex gap-2">
            {status === "running" ? (
              <Button
                variant="soft"
                className="flex-1"
                onClick={() => {
                  setControlsOpen(false);
                  void pause();
                }}
              >
                Jeda
              </Button>
            ) : (
              <Button
                variant="primary"
                className="flex-1"
                onClick={() => {
                  setControlsOpen(false);
                  void resume();
                }}
              >
                Lanjutkan
              </Button>
            )}
            <Button
              variant="danger"
              className="flex-1"
              onClick={() => {
                setControlsOpen(false);
                void stop();
              }}
            >
              Hentikan
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </span>
  );
}
