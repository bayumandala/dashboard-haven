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
        "relative inline-flex h-8 w-8 min-h-8 min-w-8 items-center justify-center rounded-[var(--radius-control)] hover:bg-sand/60 text-forest-muted hover:text-forest disabled:opacity-50 disabled:pointer-events-none",
        className,
      )}
      {...props}
    />
  );
}
