import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Maximize2, Minimize2, Settings } from "lucide-react";
import headerHaven from "../../../assets/header_haven.png";
import { IconButton } from "../ui/IconButton";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/Tooltip";
import { TimerPill } from "../../features/timer/TimerPill";
import { useUiStore } from "../../stores/uiStore";
import { WorkspaceMenu } from "./WorkspaceMenu";
import { TabNav } from "./TabNav";
import { NotificationBell } from "./NotificationBell";
import { SyncButton } from "./SyncButton";

function isTauriEnv(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function TopBar() {
  const deep = useUiStore(s => s.deep && s.activeTab === "home");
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
    <div className="sticky top-0 z-10 bg-cream px-3 pt-3">
      <header className="haven-header relative flex min-h-12 flex-wrap items-center justify-between gap-2 rounded-[var(--radius-card)] border border-sand bg-cream px-3 shadow-[var(--shadow-card)] sm:px-4 ">
        <div className="flex shrink-0 items-center lg:justify-self-start">
          <img src={headerHaven} alt="Haven" className="h-8 w-auto object-contain" />
        </div>
        <div className="lg:justify-self-center">
          {deep ? <span className="text-sm font-semibold text-sage-strong">Fokus mendalam</span> : <TabNav />}
        </div>
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5 lg:justify-self-end">
          <WorkspaceMenu />
          {!deep && <TimerPill />}
          {!deep && <>
          <span className="mx-1 h-5 w-px bg-sand" aria-hidden />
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
              {isFullscreen ? "Keluar dari layar penuh" : "Layar penuh"}
            </TooltipContent>
          </Tooltip>
          <NotificationBell />
          <SyncButton />
          <Tooltip>
            <TooltipTrigger asChild>
              <IconButton aria-label="Pengaturan" onClick={() => openSettings()}>
                <Settings size={18} aria-hidden />
              </IconButton>
            </TooltipTrigger>
            <TooltipContent side="bottom">Pengaturan</TooltipContent>
          </Tooltip>
          </>}
        </div>
      </header>
    </div>
  );
}
