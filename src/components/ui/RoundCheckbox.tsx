import { Check } from "lucide-react";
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
      onClick={() => onCheckedChange?.(!checked)}
      className="inline-flex h-11 w-11 min-h-11 min-w-11 sm:h-8 sm:w-8 sm:min-h-8 sm:min-w-8 shrink-0 items-center justify-center rounded-full disabled:opacity-50"
    >
      <span
        aria-hidden
        className={cn(
          "inline-flex size-[var(--size-checkbox)] items-center justify-center rounded-full border text-forest",
          checked
            ? "border-[var(--color-sage-strong)] bg-sage-soft"
            : "border-[var(--color-control-border)] bg-cream hover:border-[var(--color-sage-strong)]",
        )}
      >
        {checked ? <Check size={14} strokeWidth={3} /> : null}
      </span>
    </button>
  );
}
