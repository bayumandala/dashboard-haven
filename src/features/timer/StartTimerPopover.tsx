import { useState, type ReactElement, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { qk } from "../../app/queryClient";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/Popover";
import { getSetting } from "../../db/repos/settingsRepo";
import { cn } from "../../lib/cn";
import { useTimerStore } from "../../stores/timerStore";
import type { ID } from "../../types/domain";
import { primeAudio } from "./chime";

export interface StartTimerPopoverProps {
  taskId: ID | null;
  label: string;
  children: ReactNode;
  disabled?: boolean;
}

export function StartTimerPopover({ taskId, label, children, disabled }: StartTimerPopoverProps) {
  const [open, setOpen] = useState(false);
  const status = useTimerStore((s) => s.status);
  const start = useTimerStore((s) => s.start);
  const { data: defaultRaw } = useQuery({
    queryKey: qk.setting("timer.default_minutes"),
    queryFn: () => getSetting("timer.default_minutes"),
  });
  const defaultMinutes = defaultRaw ? Number.parseInt(defaultRaw, 10) : 25;
  const options = [25, 50] as const;
  const busy = disabled || status !== "idle";

  const choose = async (minutes: 25 | 50) => {
    if (busy) return;
    primeAudio();
    setOpen(false);
    await start({ taskId, label, minutes });
  };

  return (
    <Popover open={open} onOpenChange={(next) => { if (!busy) setOpen(next); }}>
      <PopoverTrigger asChild>{children as ReactElement}</PopoverTrigger>
      <PopoverContent className="w-44">
        <p className="mb-2 text-xs font-medium text-forest-muted">Pilih durasi</p>
        <div className="flex gap-2">
          {options.map((minutes) => (
            <button
              key={minutes}
              type="button"
              disabled={busy}
              aria-pressed={defaultMinutes === minutes}
              onClick={() => void choose(minutes)}
              className={cn(
                "h-9 flex-1 rounded-[var(--radius-control)] px-3 text-sm font-medium text-forest disabled:opacity-50",
                defaultMinutes === minutes
                  ? "bg-sage hover:bg-sage/90"
                  : "bg-sand/70 hover:bg-sand",
              )}
            >
              Mulai {minutes}m
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
