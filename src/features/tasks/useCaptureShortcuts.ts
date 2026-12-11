import { useEffect } from "react";
import { useTauriEvent } from "../../hooks/useTauriEvent";
import { useUiStore } from "../../stores/uiStore";

export function useCaptureShortcuts(): void {
  const requestCaptureFocus = useUiStore((s) => s.requestCaptureFocus);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent): void {
      if (!(e.ctrlKey && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k")) {
        return;
      }
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      requestCaptureFocus("ctrl-k");
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [requestCaptureFocus]);

  useTauriEvent("quick-capture://summon", () => requestCaptureFocus("hotkey"));
}
