import type { ButtonHTMLAttributes } from "react";
import { cn } from "../../lib/cn";

export function IconButton({
  className,
  type = "button",
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label"> & { "aria-label": string }) {
  return (
    <button
      type={type}
      className={cn(
        "relative inline-flex h-11 w-11 min-h-11 min-w-11 sm:h-8 sm:w-8 sm:min-h-8 sm:min-w-8 items-center justify-center rounded-[var(--radius-control)] transition-colors hover:bg-sand/60 active:bg-sand text-forest-muted hover:text-forest disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}
