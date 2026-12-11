import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Eye, EyeOff, Maximize2, Minimize2, Settings } from "lucide-react";
import headerHaven from "../../../assets/header_haven.png";
import { cn } from "../../lib/cn";
import { IconButton } from "../ui/IconButton";
import { TimerPill } from "../../features/timer/TimerPill";
import { useUiStore } from "../../stores/uiStore";
import { TabNav } from "./TabNav";
import { NotificationBell } from "./NotificationBell";
import { SyncButton } from "./SyncButton";

function isTauriEnv(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function TopBar() {
  const focusMode = useUiStore((s) => s.focusMode);
  const toggleFocusMode = useUiStore((s) => s.toggleFocusMode);
  const activeTab = useUiStore((s) => s.activeTab);
  const openSettings = useUiStore((s) => s.openSettings);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    let active = true;
    const syncState = async () => {
      try {
        if (isTauriEnv()) {
          const fs = await getCurrentWindow().isFullscreen();
          if (active) setIsFullscreen(fs);
        } else if (active) {
          setIsFullscreen(Boolean(document.fullscreenElement));
        }
      } catch {
        // ignore if window API is unavailable
      }
    };
    void syncState();
    const onChange = () => void syncState();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (isTauriEnv()) {
        void (async () => {
          try {
            const win = getCurrentWindow();
            if (await win.isFullscreen()) {
              await win.setFullscreen(false);
              if (active) setIsFullscreen(false);
            }
          } catch {
            // ignore
          }
        })();
      }
    };
    window.addEventListener("resize", onChange);
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      active = false;
      window.removeEventListener("resize", onChange);
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("fullscreenchange", onChange);
    };
  }, []);

  async function toggleFullscreen(): Promise<void> {
    try {
      if (isTauriEnv()) {
        const win = getCurrentWindow();
        const next = !(await win.isFullscreen());
        await win.setFullscreen(next);
        setIsFullscreen(next);
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // ignore if fullscreen is blocked
    }
  }

  return (
    <div className="sticky top-0 z-10 bg-cream px-3 pt-2">
      <header className="relative flex min-h-12 items-center justify-between gap-2 rounded-[var(--radius-card)] border border-sand bg-cream px-3 shadow-[var(--shadow-card)] sm:px-4">
        <div className="flex shrink-0 items-center">
          <img src={headerHaven} alt="Haven" className="h-8 w-auto object-contain" />
        </div>
        <div className="lg:pointer-events-auto lg:absolute lg:left-[calc(50vw-0.5*clamp(var(--width-side-min),20vw,var(--width-side-max))-12px)] lg:-translate-x-1/2">
          <TabNav />
        </div>
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          <TimerPill />
          <button
            type="button"
            aria-label="Focus Mode"
            title="Focus Mode"
            aria-pressed={focusMode}
            disabled={activeTab !== "home"}
            onClick={toggleFocusMode}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--color-control-border)] bg-cream px-2.5 text-sm font-medium text-forest transition-colors hover:bg-sand/60 active:bg-sand disabled:opacity-50",
              focusMode && "bg-sand/80",
            )}
          >
            {focusMode ? <EyeOff size={15} aria-hidden /> : <Eye size={15} aria-hidden />}
            <span className="hidden sm:inline">Focus Mode</span>
          </button>
          <NotificationBell />
          <SyncButton />
          <IconButton aria-label="Settings" title="Settings" onClick={() => openSettings()}>
            <Settings size={18} aria-hidden />
          </IconButton>
          <IconButton
            aria-label={isFullscreen ? "Keluar dari layar penuh" : "Mode layar penuh"}
            title={isFullscreen ? "Keluar Full Screen" : "Full Screen"}
            aria-pressed={isFullscreen}
            onClick={() => void toggleFullscreen()}
          >
            {isFullscreen ? <Minimize2 size={18} aria-hidden /> : <Maximize2 size={18} aria-hidden />}
          </IconButton>
        </div>
      </header>
    </div>
  );
}
