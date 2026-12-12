import type { SyncSourceId, SyncSourceStatus } from "../types/integrations";
import { createIcsSyncSource } from "./calendar/IcsCalendarProvider";

export interface SyncSource {
  id: SyncSourceId;
  label: string;
  getStatus(): Promise<SyncSourceStatus>;
  syncNow(): Promise<SyncSourceStatus>;
}

const sources: SyncSource[] = [];

export function registerSyncSource(s: SyncSource): void {
  const existing = sources.findIndex((src) => src.id === s.id);
  if (existing >= 0) {
    sources[existing] = s;
  } else {
    sources.push(s);
  }
}

export function listSyncSources(): SyncSource[] {
  return [...sources];
}

export async function syncAllSources(): Promise<SyncSourceStatus[]> {
  const statuses = await Promise.all(
    sources.map((src) => src.getStatus()),
  );
  const configured = sources.filter(
    (_src, index) => statuses[index]?.state !== "not_configured",
  );
  return Promise.all(configured.map((src) => src.syncNow()));
}

function placeholder(id: SyncSourceId, label: string): SyncSource {
  const status = (): SyncSourceStatus => ({
    id,
    label,
    state: "not_configured",
    lastSyncedAt: null,
    lastError: null,
  });
  return {
    id,
    label,
    getStatus: () => Promise.resolve(status()),
    syncNow: () => Promise.resolve(status()),
  };
}

registerSyncSource(createIcsSyncSource("outlook"));
registerSyncSource(createIcsSyncSource("google"));
registerSyncSource(placeholder("email-outlook", "Email Classic Outlook"));
