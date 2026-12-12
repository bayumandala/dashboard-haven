import { useEffect, useRef } from "react";
import { syncAllSources } from "../../integrations/syncRegistry";

export function useExternalSync(): void {
  const running = useRef(false);

  useEffect(() => {
    let cancelled = false;

    const check = async () => {
      if (running.current || cancelled) return;
      running.current = true;
      try {
        await syncAllSources();
      } catch {
        // Status kegagalan tampil lewat indikator sinkronisasi.
      } finally {
        running.current = false;
      }
    };

    const initial = setTimeout(() => void check(), 5_000);
    const interval = setInterval(() => void check(), 30 * 60_000);
    return () => {
      cancelled = true;
      clearTimeout(initial);
      clearInterval(interval);
    };
  }, []);
}
