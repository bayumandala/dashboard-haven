import type { SyncSourceId, SyncSourceStatus } from "../types/integrations";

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

registerSyncSource(placeholder("ics-outlook", "Kalender Outlook (.ics)"));
registerSyncSource(placeholder("ics-google", "Kalender Google (.ics)"));
registerSyncSource(placeholder("email-outlook", "Email Classic Outlook"));
