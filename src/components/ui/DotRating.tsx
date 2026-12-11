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
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const current = value ?? 0;
    const next =
      e.key === "ArrowRight"
        ? Math.min(5, current + 1)
        : Math.max(1, current - 1);
    onChange(next);
    buttonRefs.current[next - 1]?.focus();
  }

  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-sm text-forest">{label}</span>
      <div className="flex items-center gap-1">
        <div
          role="radiogroup"
          aria-label={label}
          onKeyDown={handleKeyDown}
          className="flex items-center gap-0.5"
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
              aria-label={`${label} ${v} dari 5`}
              disabled={disabled}
              onClick={() => onChange(v)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full disabled:opacity-50 disabled:pointer-events-none"
            >
              <span
                aria-hidden
                className={cn(
                  "size-[14px] rounded-full",
                  value !== null && v <= value ? "bg-sage" : "bg-sand",
                )}
              />
            </button>
          ))}
        </div>
        <span className="min-w-9 text-xs text-forest-muted">({value ?? 0}/5)</span>
      </div>
    </div>
  );
}
