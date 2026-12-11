import { cn } from "../../lib/cn";

export interface ProgressDotsProps {
  value: number;
  className?: string;
}

export function ProgressDots({ value, className }: ProgressDotsProps) {
  const filled = Math.min(10, Math.max(0, Math.round(value / 10)));
  const clamped = Math.min(100, Math.max(0, value));
  return (
    <span
      role="progressbar"
      aria-label="Progres proyek"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
      className={cn("inline-flex shrink-0 items-center gap-1", className)}
    >
      {Array.from({ length: 10 }, (_, i) => (
        <span
          key={i}
          aria-hidden
          className={cn(
            "size-2 rounded-full",
            i < filled
              ? "bg-sage-strong"
              : "border border-[var(--color-control-border)] bg-sand",
          )}
        />
      ))}
    </span>
  );
}
