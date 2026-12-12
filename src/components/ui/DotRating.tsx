import { useRef, type KeyboardEvent } from "react";
import { cn } from "../../lib/cn";

export interface DotRatingProps {
  label: string;
  value: number | null;
  onChange: (value: number) => void;
  disabled?: boolean;
}

export function DotRating({ label, value, onChange, disabled }: DotRatingProps) {
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  function handleKeyDown(e: KeyboardEvent<HTMLDivElement>): void {
    if (disabled) return;
    const isNext = e.key === "ArrowRight" || e.key === "ArrowDown";
    const isPrev = e.key === "ArrowLeft" || e.key === "ArrowUp";
    if (!isNext && !isPrev) return;
    e.preventDefault();
    const current = value ?? 0;
    const next = isNext
      ? current === 0 || current >= 5
        ? 1
        : current + 1
      : current <= 1
        ? 5
        : current - 1;
    onChange(next);
    buttonRefs.current[next - 1]?.focus();
  }

  return (
    <div className="flex items-center gap-2">
      <span className="w-12 shrink-0 text-sm text-forest">{label}</span>
      <div
        role="radiogroup"
        aria-label={label}
        onKeyDown={handleKeyDown}
        className="flex min-w-0 flex-1 items-center justify-between"
      >
        {[1, 2, 3, 4, 5].map((v) => (
          <button
            key={v}
            ref={(el) => {
              buttonRefs.current[v - 1] = el;
            }}
            type="button"
            role="radio"
            aria-checked={value === v}
            tabIndex={value === v || (value === null && v === 1) ? 0 : -1}
            aria-label={`${label} ${v} dari 5`}
            disabled={disabled}
            onClick={() => onChange(v)}
            className="pressable inline-flex h-10 w-8 sm:h-7 sm:w-7 items-center justify-center rounded-full hover:bg-sand/50 active:bg-sand disabled:opacity-50"
          >
            <span
              aria-hidden
              className={cn(
                "size-[var(--size-dot)] rounded-full border",
                value !== null && v <= value
                  ? "border-[var(--color-sage-strong)] bg-sage-strong"
                  : "border-[var(--color-control-border)] bg-sand",
              )}
            />
          </button>
        ))}
      </div>
      <span className="min-w-8 shrink-0 text-right text-xs tabular-nums text-forest-muted">
        ({value ?? 0}/5)
      </span>
    </div>
  );
}
