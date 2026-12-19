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
      className={cn("flex scroll-mt-[calc(var(--topbar-h)+8px)] flex-col", open && "gap-1", className)}
    >
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => onOpenChange(!open)}
          className={cn("collapsible-toggle flex min-w-0 flex-1 items-center gap-1 text-left", open ? "min-h-8" : "min-h-5")}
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
      <div id={panelId} className="expand-grid" data-open={open} inert={!open}>
        <div>{children}</div>
      </div>
    </section>
  );
}
