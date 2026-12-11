import { useEffect, useRef } from "react";
import { getSetting } from "../../db/repos/settingsRepo";
import { toLocalDate, todayLocal } from "../../lib/dates";
import { runBackup } from "./backupService";

export function useAutoBackup(): void {
  const running = useRef(false);

  useEffect(() => {
    let cancelled = false;

    const check = async () => {
      if (running.current || cancelled) return;
      running.current = true;
      try {
        const dir = await getSetting("backup.dir");
        if (!dir) return;
        const lastAt = await getSetting("backup.last_at");
        const due = !lastAt || toLocalDate(new Date(lastAt)) !== todayLocal();
        if (due) {
          await runBackup("auto");
        }
      } catch {
        // Status kegagalan tampil lewat indikator sinkronisasi.
      } finally {
        running.current = false;
      }
    };

    const initial = setTimeout(() => void check(), 10_000);
    const interval = setInterval(() => void check(), 30 * 60_000);
    return () => {
      cancelled = true;
      clearTimeout(initial);
      clearInterval(interval);
    };
  }, []);
}
