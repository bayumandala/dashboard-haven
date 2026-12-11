import { Eye, EyeOff, Settings, Sprout } from "lucide-react";
import { IconButton } from "../ui/IconButton";
import { TimerPill } from "../../features/timer/TimerPill";
import { useUiStore } from "../../stores/uiStore";
import { TabNav } from "./TabNav";
import { NotificationBell } from "./NotificationBell";
import { SyncButton } from "./SyncButton";

export function TopBar() {
  const focusMode = useUiStore((s) => s.focusMode);
  const toggleFocusMode = useUiStore((s) => s.toggleFocusMode);
  const activeTab = useUiStore((s) => s.activeTab);
  const openSettings = useUiStore((s) => s.openSettings);

  return (
    <header className="sticky top-0 z-10 flex h-[56px] items-center justify-between border-b border-sand bg-cream px-4">
      <div className="flex items-center gap-2">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-sage">
          <Sprout size={16} className="text-forest" aria-hidden />
        </span>
        <span className="font-display text-sm font-semibold tracking-[0.14em] text-forest">HAVEN</span>
      </div>
      <TabNav />
      <div className="flex items-center gap-1.5">
        <TimerPill />
        <IconButton
          aria-label="Focus Mode"
          title="Focus Mode"
          aria-pressed={focusMode}
          disabled={activeTab !== "home"}
          onClick={toggleFocusMode}
        >
          {focusMode ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
        </IconButton>
        <NotificationBell />
        <SyncButton />
        <IconButton aria-label="Settings" title="Settings" onClick={() => openSettings()}>
          <Settings size={18} aria-hidden />
        </IconButton>
      </div>
    </header>
  );
}
