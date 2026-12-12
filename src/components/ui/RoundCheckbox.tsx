import { cn } from "../../lib/cn";

export interface RoundCheckboxProps {
  checked: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  "aria-label": string;
}

export function RoundCheckbox({
  checked,
  onCheckedChange,
  disabled,
  "aria-label": ariaLabel,
}: RoundCheckboxProps) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      data-checked={checked}
      onClick={() => onCheckedChange?.(!checked)}
      className="pressable inline-flex h-11 w-11 min-h-11 min-w-11 sm:h-8 sm:w-8 sm:min-h-8 sm:min-w-8 shrink-0 items-center justify-center rounded-full disabled:opacity-50"
    >
      <span
        aria-hidden
        className={cn(
          "inline-flex size-[var(--size-checkbox)] items-center justify-center rounded-full border text-forest transition-colors duration-200",
          checked
            ? "border-[var(--color-sage-strong)] bg-sage-soft"
            : "border-[var(--color-control-border)] bg-cream hover:border-[var(--color-sage-strong)]",
        )}
      >
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          className="size-[14px]"
          fill="none"
          stroke="currentColor"
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path className="task-check-path" d="M20 6 9 17l-5-5" />
        </svg>
      </span>
    </button>
  );
}
