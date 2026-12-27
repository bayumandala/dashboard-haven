import * as PopoverPrimitive from "@radix-ui/react-popover";
import type { ComponentProps } from "react";
import { cn } from "../../lib/cn";
import { useAnimatedHeight } from "../../hooks/useAnimatedHeight";

export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;
export const PopoverAnchor = PopoverPrimitive.Anchor;

export type PopoverContentProps = ComponentProps<typeof PopoverPrimitive.Content>;

export function PopoverContent({ className, align = "end", sideOffset = 6, ref: forwardedRef, ...props }: PopoverContentProps) {
  const animatedRef = useAnimatedHeight<HTMLDivElement>();
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        ref={(node) => {
          animatedRef(node);
          if (typeof forwardedRef === "function") forwardedRef(node);
          else if (forwardedRef && typeof forwardedRef === "object") forwardedRef.current = node;
        }}
        data-slot="popover-content"
        align={align}
        sideOffset={sideOffset}
        className={cn(
          "z-20 rounded-[var(--radius-card)] border p-3 shadow-[var(--shadow-overlay)]",
          !(className && /\bborder-(?!w)/.test(className)) && "border-sand",
          !(className && /\bbg-/.test(className)) && "bg-paper-raised",
          className,
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
}
