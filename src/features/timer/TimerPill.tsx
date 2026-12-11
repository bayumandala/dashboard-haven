import { Timer } from "lucide-react";

export function TimerPill() {
  return (
    <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-sand/70 px-3 text-sm text-forest">
      <Timer size={16} aria-hidden />
      <span className="tabular-nums">25:00</span>
    </span>
  );
}
