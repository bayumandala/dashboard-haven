import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

export interface SectionHeaderProps {
  title: ReactNode;
  right?: ReactNode;
  className?: string;
  titleClassName?: string;
}

export function SectionHeader({ title, right, className, titleClassName }: SectionHeaderProps) {
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-2", className)}>
      <h2 className={cn("font-display font-semibold text-forest", titleClassName ?? "text-base")}>
        {title}
      </h2>
      {right}
    </div>
  );
}
