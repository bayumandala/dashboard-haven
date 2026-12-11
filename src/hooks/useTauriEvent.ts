import { listen, type Event, type UnlistenFn } from "@tauri-apps/api/event";
import { useEffect, useRef } from "react";

export function useTauriEvent<T>(
  eventName: string,
  handler: (event: Event<T>) => void,
): void {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    let unlisten: UnlistenFn | undefined;
    let cancelled = false;

    listen<T>(eventName, (event) => handlerRef.current(event))
      .then((fn) => {
        if (cancelled) {
          fn();
        } else {
          unlisten = fn;
        }
      })
      .catch(() => {
        // Backend event tidak tersedia (mis. di luar Tauri); abaikan.
      });

    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [eventName]);
}
