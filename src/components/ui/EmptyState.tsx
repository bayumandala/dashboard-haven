import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

export function EmptyState({
  title,
  description,
  action,
  children,
  className,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex w-full flex-col items-center justify-center gap-2 px-4 py-10 text-center", className)}>
      <h2 className="font-display text-md font-semibold text-forest">{title}</h2>
      {description ? <p className="text-sm text-forest-muted">{description}</p> : null}
      {action ?? children}
    </div>
  );
}
