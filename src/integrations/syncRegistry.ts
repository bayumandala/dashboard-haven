import { invalidate } from "../app/queryClient";
import { upsertDigests } from "../db/repos/emailRepo";
import { getSetting, setSetting } from "../db/repos/settingsRepo";
import { nowIso } from "../lib/dates";
import { buildEmailDigests } from "../lib/emailDigest";
import type { IsoDateTime } from "../types/domain";
import type { SyncSourceId, SyncSourceStatus } from "../types/integrations";
import { createIcsSyncSource } from "./calendar/IcsCalendarProvider";
import { OutlookNotRunningError, outlookComProvider } from "./email/OutlookComProvider";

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

function createEmailOutlookSyncSource(): SyncSource {
  const id = "email-outlook" as const;
  const label = "Email Classic Outlook";
  const lastAtKey = `sync.${id}.last_at`;
  const lastErrorKey = `sync.${id}.last_error`;

  const readStatus = async (): Promise<{
    lastSyncedAt: IsoDateTime | null;
    lastError: string | null;
  }> => {
    const [lastAt, lastError] = await Promise.all([
      getSetting(lastAtKey),
      getSetting(lastErrorKey),
    ]);
    const parsed = lastAt ? Date.parse(lastAt) : Number.NaN;
    return {
      lastSyncedAt: Number.isNaN(parsed) ? null : (lastAt as IsoDateTime),
      lastError: lastError?.trim() ? lastError : null,
    };
  };

  const getStatus = async (): Promise<SyncSourceStatus> => {
    const { lastSyncedAt, lastError } = await readStatus();
    if (lastError) {
      return {
        id,
        label,
        state: lastError.startsWith("Offline") ? "offline" : "error",
        lastSyncedAt,
        lastError,
      };
    }
    return { id, label, state: "ok", lastSyncedAt, lastError: null };
  };

  const syncNow = async (): Promise<SyncSourceStatus> => {
    const before = await readStatus();
    try {
      const rawEmails = await outlookComProvider.fetchRecentEmails(48);
      const digests = buildEmailDigests(rawEmails);
      await upsertDigests(digests);
      const syncedAt = nowIso();
      await setSetting(lastAtKey, syncedAt);
      await setSetting(lastErrorKey, "");
      invalidate.emails();
      invalidate.sync();
      return { id, label, state: "ok", lastSyncedAt: syncedAt, lastError: null };
    } catch (err) {
      const offline =
        err instanceof OutlookNotRunningError ||
        (err instanceof Error && err.name === "OutlookNotRunningError");
      const base =
        err instanceof Error ? err.message.trim().slice(0, 200) : String(err);
      const message = offline
        ? base.startsWith("Offline")
          ? base
          : `Offline: ${base || "Classic Outlook is not running"}`
        : base || "Sinkronisasi gagal";
      try {
        await setSetting(lastErrorKey, message);
      } catch {
        // Status tetap dikembalikan walau pencatatan gagal.
      }
      invalidate.emails();
      invalidate.sync();
      return {
        id,
        label,
        state: offline ? "offline" : "error",
        lastSyncedAt: before.lastSyncedAt,
        lastError: message,
      };
    }
  };

  return { id, label, getStatus, syncNow };
}

registerSyncSource(createIcsSyncSource("outlook"));
registerSyncSource(createIcsSyncSource("google"));
registerSyncSource(createEmailOutlookSyncSource());
