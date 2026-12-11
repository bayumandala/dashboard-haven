import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

export type BadgeVariant = "category" | "pribadi" | "kerja" | "high" | "med" | "low" | "danger";

const VARIANTS: Record<BadgeVariant, string> = {
  category: "bg-sage-soft/70 text-forest",
  pribadi: "bg-[#646E7A] text-white",
  kerja: "bg-danger/50 text-forest",
  high: "bg-danger text-white",
  med: "bg-sand text-forest",
  low: "border border-sand text-forest",
  danger: "bg-danger-soft text-danger",
};

export interface BadgeProps {
  children: ReactNode;
  variant?: BadgeVariant;
  className?: string;
}

export function Badge({ children, variant = "med", className }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs",
        VARIANTS[variant],
        className,
      )}
    >
      {children}
    </span>
  );
}
