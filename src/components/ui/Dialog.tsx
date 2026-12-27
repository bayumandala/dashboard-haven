import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../../lib/cn";
import { useAnimatedHeight } from "../../hooks/useAnimatedHeight";
import { IconButton } from "./IconButton";

export interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  children: ReactNode;
  headerActions?: ReactNode;
  contentClassName?: string;
}

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  headerActions,
  contentClassName,
}: DialogProps) {
  const animatedRef = useAnimatedHeight<HTMLDivElement>();
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-20 bg-forest/30 backdrop-blur-[var(--blur-overlay)]" />
        <DialogPrimitive.Content
          ref={animatedRef}
          data-slot="dialog-content"
          onSubmitCapture={event => {
            const form = event.target;
            if (!(form instanceof HTMLFormElement)) return;
            requestAnimationFrame(() => {
              const invalid = form.querySelector<HTMLElement>('[aria-invalid="true"], :invalid:not(form)');
              invalid?.focus();
            });
          }}
          className={cn(
            "fixed left-1/2 top-1/2 z-20 max-h-[90dvh] w-[min(92vw,var(--width-dialog))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[var(--radius-card)] border border-sand bg-paper-raised p-5 shadow-[var(--shadow-overlay)]",
            contentClassName,
          )}
        >
          <div className="mb-4 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <DialogPrimitive.Title className="font-display text-lg font-semibold text-forest">
                {title}
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="text-sm text-forest-muted">
                {description}
              </DialogPrimitive.Description>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {headerActions}
              <DialogPrimitive.Close asChild>
                <IconButton aria-label="Tutup dialog">
                  <X size={18} aria-hidden />
                </IconButton>
              </DialogPrimitive.Close>
            </div>
          </div>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
