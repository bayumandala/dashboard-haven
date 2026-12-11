import type { IsoDateTime, LocalDate } from "../types/domain";
import type { SyncSourceStatus } from "../types/integrations";
import { addDays, toLocalDate } from "./dates";

export type SyncHubState = "healthy" | "neutral" | "warning";

export interface SyncHubIndicatorInput {
  backupDirSet: boolean;
  lastBackupStatus: string | null;
  lastBackupAt: IsoDateTime | null;
  sources: SyncSourceStatus[];
}

export function syncHubIndicator(
  i: SyncHubIndicatorInput,
  today: LocalDate,
): SyncHubState {
  if (
    i.lastBackupStatus?.startsWith("error") ||
    i.sources.some((s) => s.state === "error")
  ) {
    return "warning";
  }
  if (i.backupDirSet && i.lastBackupStatus === "ok" && i.lastBackupAt) {
    const lastLocal = toLocalDate(new Date(i.lastBackupAt));
    if (lastLocal >= addDays(today, -1)) {
      return "healthy";
    }
  }
  return "neutral";
}
