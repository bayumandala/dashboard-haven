import { useCallback, type CSSProperties, type MouseEventHandler, type ReactNode, type Ref } from "react";
import { cn } from "../../lib/cn";
import { useAnimatedHeight } from "../../hooks/useAnimatedHeight";

export function Card({
  children,
  className,
  compact,
  style,
  ref,
  onClick,
}: {
  children?: ReactNode;
  className?: string;
  compact?: boolean;
  style?: CSSProperties;
  ref?: Ref<HTMLDivElement>;
  onClick?: MouseEventHandler<HTMLDivElement>;
}) {
  const animatedRef = useAnimatedHeight<HTMLDivElement>();

  const setRef = useCallback(
    (node: HTMLDivElement | null): void => {
      animatedRef(node);
      if (typeof ref === "function") {
        ref(node);
      } else if (ref) {
        (ref as { current: HTMLDivElement | null }).current = node;
      }
    },
    [animatedRef, ref],
  );

  return (
    <div
      data-card={compact ? "compact" : "regular"}
      ref={setRef}
      style={style}
      onClick={onClick}
      className={cn(
        "bg-cream border border-sand rounded-[var(--radius-card)]",
        !(className && /\bshadow-/.test(className)) && "shadow-[var(--shadow-card)]",
        compact ? "p-3" : "p-4",
        className,
      )}
    >
      {children}
    </div>
  );
}
