import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

export function Card({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <div className={cn("bg-cream border border-sand rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-4", className)}>
      {children}
    </div>
  );
}
