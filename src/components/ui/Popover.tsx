import * as PopoverPrimitive from "@radix-ui/react-popover";
import type { ComponentProps } from "react";
import { cn } from "../../lib/cn";

export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;
export const PopoverAnchor = PopoverPrimitive.Anchor;

export type PopoverContentProps = ComponentProps<typeof PopoverPrimitive.Content>;

export function PopoverContent({ className, align = "end", sideOffset = 6, ...props }: PopoverContentProps) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        data-slot="popover-content"
        align={align}
        sideOffset={sideOffset}
        className={cn(
          "z-20 rounded-[var(--radius-card)] border p-3 shadow-[var(--shadow-overlay)]",
          !(className && /\bborder-(?!w)/.test(className)) && "border-sand",
          !(className && /\bbg-/.test(className)) && "bg-cream",
          className,
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
}
