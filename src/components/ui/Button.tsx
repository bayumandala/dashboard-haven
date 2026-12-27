import type { ButtonHTMLAttributes } from "react";
import { cn } from "../../lib/cn";

export type ButtonVariant = "primary" | "soft" | "outline" | "ghost" | "danger";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-sage text-forest hover:bg-sage/90 active:bg-sage/80 rounded-[var(--radius-control)] min-h-11 sm:min-h-9 sm:h-9 px-3",
  outline: "border border-control-border hover:bg-sage-mist rounded-[var(--radius-control)] min-h-11 sm:min-h-9 px-3",
  soft: "bg-sand-soft text-forest hover:bg-sand active:bg-sand rounded-[var(--radius-control)] min-h-11 sm:min-h-9 sm:h-9 px-3",
  ghost: "hover:bg-sand/60 active:bg-sand text-forest-muted hover:text-forest rounded-[var(--radius-control)] min-h-11 sm:min-h-9 sm:h-9 px-3",
  danger: "bg-danger-soft text-danger hover:bg-danger-soft/80 active:bg-danger-soft/70 rounded-[var(--radius-control)] min-h-11 sm:min-h-9 sm:h-9 px-3",
};

const FONT_WEIGHT_RE = /\bfont-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black)\b/;

export function Button({
  variant = "primary",
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return (
    <button
      type={type}
      className={cn(
        "pressable inline-flex items-center justify-center gap-1.5 text-sm disabled:opacity-50",
        !(className && FONT_WEIGHT_RE.test(className)) && "font-medium",
        VARIANTS[variant],
        className,
      )}
      {...props}
    />
  );
}
