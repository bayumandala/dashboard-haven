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
      className="inline-flex h-8 w-8 min-h-8 min-w-8 shrink-0 items-center justify-center rounded-full disabled:opacity-50 disabled:pointer-events-none"
    >
      <span
        aria-hidden
        className={cn(
          "inline-flex size-[22px] items-center justify-center rounded-full border text-forest",
          checked
            ? "border-sage bg-sage-soft"
            : "border-sand-strong bg-cream hover:border-sage",
        )}
      >
        {checked ? <Check size={14} strokeWidth={3} /> : null}
      </span>
    </button>
  );
}
