import { Bell } from "lucide-react";
import { IconButton } from "../ui/IconButton";

export function NotificationBell({ count = 0 }: { count?: number }) {
  return (
    <IconButton aria-label="Notifikasi">
      <Bell size={18} aria-hidden />
      {count > 0 ? (
        <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-xs text-cream tabular-nums">
          {count}
        </span>
      ) : null}
    </IconButton>
  );
}
