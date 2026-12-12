import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { Maximize2, Minimize2, Settings } from "lucide-react";
import headerHaven from "../../../assets/header_haven.png";
import { IconButton } from "../ui/IconButton";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/Tooltip";
import { TimerPill } from "../../features/timer/TimerPill";
import { useUiStore } from "../../stores/uiStore";
import { TabNav } from "./TabNav";
import { NotificationBell } from "./NotificationBell";
import { SyncButton } from "./SyncButton";

function isTauriEnv(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function TopBar() {
  const openSettings = useUiStore((s) => s.openSettings);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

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
          <Tooltip>
            <TooltipTrigger asChild>
              <IconButton
                aria-label={isFullscreen ? "Keluar dari layar penuh" : "Mode layar penuh"}
                aria-pressed={isFullscreen}
                onClick={() => void toggleFullscreen()}
              >
                {isFullscreen ? <Minimize2 size={18} aria-hidden /> : <Maximize2 size={18} aria-hidden />}
              </IconButton>
            </TooltipTrigger>
            <TooltipContent side="bottom">
              {isFullscreen ? "Keluar Full Screen" : "Full Screen"}
            </TooltipContent>
          </Tooltip>
          <NotificationBell />
          <SyncButton />
          <Tooltip>
            <TooltipTrigger asChild>
              <IconButton aria-label="Settings" onClick={() => openSettings()}>
                <Settings size={18} aria-hidden />
              </IconButton>
            </TooltipTrigger>
            <TooltipContent side="bottom">Pengaturan</TooltipContent>
          </Tooltip>
          <div
            aria-label="Tanggal dan jam saat ini"
            className="hidden sm:flex flex-col items-end justify-center pl-1 leading-tight"
          >
            <span className="text-[11px] font-medium text-forest-muted">
              {format(now, "EEE, d MMM yyyy", { locale: idLocale })}
            </span>
            <span className="text-xs font-bold text-forest tabular-nums">
              {format(now, "HH:mm:ss")}
            </span>
          </div>
        </div>
      </header>
    </div>
  );
}
