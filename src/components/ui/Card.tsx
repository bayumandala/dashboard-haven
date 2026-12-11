import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

export function Card({ children, className, compact }: { children?: ReactNode; className?: string; compact?: boolean }) {
  return (
    <div
      className={cn(
        "bg-cream border border-sand rounded-[var(--radius-card)]",
        !(className && /\bshadow-/.test(className)) && "shadow-[var(--shadow-card)]",
        compact ? "p-3" : "p-4",
        className,
      )}
    >
      {children}
    </div>
  );
}
