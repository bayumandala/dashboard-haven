import { ChevronDown, ChevronRight } from "lucide-react";
import { useId, type ReactNode } from "react";
import { cn } from "../../lib/cn";

export interface CollapsibleProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}

export function Collapsible({
  open,
  onOpenChange,
  title,
  right,
  children,
  className,
  id,
}: CollapsibleProps) {
  const panelId = useId();
  return (
    <section
      id={id}
      className={cn("flex scroll-mt-[calc(var(--topbar-h)+8px)] flex-col gap-1", className)}
    >
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => onOpenChange(!open)}
          className="flex min-h-8 min-w-0 items-center gap-1 text-left"
        >
          {open ? (
            <ChevronDown size={16} aria-hidden className="shrink-0 text-forest-muted" />
          ) : (
            <ChevronRight size={16} aria-hidden className="shrink-0 text-forest-muted" />
          )}
          <span className="truncate text-xs tracking-wider uppercase text-forest-muted">
            {title}
          </span>
        </button>
        {right}
      </div>
      {open ? <div id={panelId}>{children}</div> : null}
    </section>
  );
}
