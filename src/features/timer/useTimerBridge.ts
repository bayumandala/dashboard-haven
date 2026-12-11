import { useEffect } from "react";
import { useTauriEvent } from "../../hooks/useTauriEvent";
import { useTimerStore } from "../../stores/timerStore";

export function useTimerBridge(): void {
  const hydrate = useTimerStore((s) => s.hydrate);
  const onFinished = useTimerStore((s) => s.onFinished);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useTauriEvent<{ sessionId: string }>("timer://finished", (event) => {
    const sessionId = event.payload?.sessionId;
    if (sessionId) void onFinished(sessionId);
  });

  useTauriEvent("tray://toggle-timer", () => {
    void useTimerStore.getState().togglePause();
  });
}
