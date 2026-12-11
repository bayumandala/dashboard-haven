import { useRef, type KeyboardEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { invalidate, qk } from "../../app/queryClient";
import { Button } from "../../components/ui/Button";
import { getSetting, setSetting } from "../../db/repos/settingsRepo";
import { cn } from "../../lib/cn";
import { playChime, primeAudio } from "../timer/chime";

export function TimerSection() {
  const { data: defaultRaw } = useQuery({
    queryKey: qk.setting("timer.default_minutes"),
    queryFn: () => getSetting("timer.default_minutes"),
  });
  const { data: muteRaw } = useQuery({
    queryKey: qk.setting("timer.mute_chime"),
    queryFn: () => getSetting("timer.mute_chime"),
  });

  const defaultMinutes = defaultRaw ? Number.parseInt(defaultRaw, 10) : 25;
  const muted = muteRaw === "1";
  const radioRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const durations = [25, 50] as const;

  const chooseDefault = async (minutes: 25 | 50) => {
    await setSetting("timer.default_minutes", String(minutes));
    invalidate.settings();
  };

  function handleDurationKeyDown(e: KeyboardEvent<HTMLDivElement>): void {
    const isNext = e.key === "ArrowRight" || e.key === "ArrowDown";
    const isPrev = e.key === "ArrowLeft" || e.key === "ArrowUp";
    if (!isNext && !isPrev) return;
    e.preventDefault();
    const index = durations.indexOf(defaultMinutes === 50 ? 50 : 25);
    const next = (index + (isNext ? 1 : -1) + durations.length) % durations.length;
    void chooseDefault(durations[next]);
    radioRefs.current[next]?.focus();
  }

  const toggleMute = async (next: boolean) => {
    await setSetting("timer.mute_chime", next ? "1" : "0");
    invalidate.settings();
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="mb-2 text-sm font-medium text-forest">Durasi default</p>
        <div
          className="flex gap-2"
          role="radiogroup"
          aria-label="Durasi default"
          onKeyDown={handleDurationKeyDown}
        >
          {durations.map((minutes, i) => (
            <button
              key={minutes}
              ref={(el) => {
                radioRefs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={defaultMinutes === minutes}
              tabIndex={defaultMinutes === minutes || (defaultMinutes !== 50 && i === 0) ? 0 : -1}
              onClick={() => void chooseDefault(minutes)}
              className={cn(
                "h-9 flex-1 rounded-[var(--radius-control)] px-3 text-sm font-medium text-forest",
                defaultMinutes === minutes
                  ? "bg-sage hover:bg-sage/90"
                  : "bg-sand/70 hover:bg-sand",
              )}
            >
              {minutes}m
            </button>
          ))}
        </div>
      </div>

      <label className="flex cursor-pointer items-center justify-between gap-4 rounded-[var(--radius-control)] bg-sand/50 px-3 py-2">
        <span className="text-sm text-forest">Bisukan suara lonceng</span>
        <input
          type="checkbox"
          checked={muted}
          onChange={(e) => void toggleMute(e.target.checked)}
          className="h-4 w-4 shrink-0 accent-sage"
          aria-label="Bisukan suara lonceng"
        />
      </label>

      <div>
        <Button
          variant="soft"
          onClick={() => {
            primeAudio();
            playChime();
          }}
        >
          Uji suara
        </Button>
      </div>
    </div>
  );
}
