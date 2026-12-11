import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

export function EmptyState({
  title,
  description,
  action,
  children,
  className,
  compact = false,
  headingAs = "h2",
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children?: ReactNode;
  className?: string;
  compact?: boolean;
  headingAs?: "h1" | "h2";
}) {
  const Heading = headingAs;
  return (
    <div
      className={cn(
        "flex w-full flex-col items-center justify-center gap-2 px-4 text-center",
        compact ? "py-2.5" : "py-10",
        className,
      )}
    >
      <Heading
        className={cn(
          "font-display",
          compact ? "text-xs font-medium text-forest-muted" : "text-md font-semibold text-forest",
        )}
      >
        {title}
      </Heading>
      {description ? <p className="text-sm text-forest-muted">{description}</p> : null}
      {action ?? children}
    </div>
  );
}
