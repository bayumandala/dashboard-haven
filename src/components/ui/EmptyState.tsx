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
      <svg aria-hidden="true" width={compact ? 32 : 64} viewBox="0 0 72 56" fill="none" className="botanical text-sage-strong">
        <ellipse cx="36" cy="48" rx="25" ry="4" fill="var(--color-sand-soft)"/>
        <path d="M34 34Q11 38 9 14Q30 11 34 34Z" fill="var(--color-sage-soft)"/>
        <path d="M38 26Q38 4 62 4Q60 26 38 26Z" fill="var(--color-sage)"/>
        <path d="M35 48Q33 26 54 11M35 37Q28 26 17 20M38 40Q46 29 57 32Q51 44 38 40Z" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
      </svg>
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
