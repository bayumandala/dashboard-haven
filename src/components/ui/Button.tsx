import type { ButtonHTMLAttributes } from "react";
import { cn } from "../../lib/cn";

export type ButtonVariant = "primary" | "soft" | "ghost" | "danger";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-sage text-forest hover:bg-sage/90 active:bg-sage/80 rounded-[var(--radius-control)] min-h-11 sm:min-h-9 sm:h-9 px-3 font-medium",
  soft: "bg-sage-soft/60 text-forest hover:bg-sage-soft/80 active:bg-sage-soft rounded-[var(--radius-control)] min-h-11 sm:min-h-9 sm:h-9 px-3 font-medium",
  ghost: "hover:bg-sand/60 active:bg-sand text-forest-muted hover:text-forest rounded-[var(--radius-control)] min-h-11 sm:min-h-9 sm:h-9 px-3 font-medium",
  danger: "bg-danger-soft text-danger hover:bg-danger-soft/80 active:bg-danger-soft/70 rounded-[var(--radius-control)] min-h-11 sm:min-h-9 sm:h-9 px-3 font-medium",
};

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
        "inline-flex items-center justify-center gap-1.5 text-sm transition-colors disabled:opacity-50",
        VARIANTS[variant],
        className,
      )}
      {...props}
    />
  );
}
