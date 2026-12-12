import { fetch } from "@tauri-apps/plugin-http";
import { invalidate } from "../../app/queryClient";
import { upsertExternalEvents } from "../../db/repos/eventsRepo";
import { getSetting, setSetting } from "../../db/repos/settingsRepo";
import { addDays, localDayBoundsUtc, todayLocal } from "../../lib/dates";
import { parseIcsFeed } from "../../lib/icsParser";
import type { IsoDateTime } from "../../types/domain";
import type {
  NormalizedCalendarEvent,
  SyncSourceId,
  SyncSourceStatus,
} from "../../types/integrations";
import type { SyncSource } from "../syncRegistry";
import type { CalendarProvider } from "./CalendarProvider";

type IcsSource = "outlook" | "google";

const URL_KEYS: Record<IcsSource, string> = {
  outlook: "ics.outlook_url",
  google: "ics.google_url",
};

const SYNC_IDS: Record<IcsSource, SyncSourceId> = {
  outlook: "ics-outlook",
  google: "ics-google",
};

const LABELS: Record<IcsSource, string> = {
  outlook: "Kalender Outlook (.ics)",
  google: "Kalender Google (.ics)",
};

export function normalizeIcsUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error("URL .ics belum diisi");
  }
  if (/^webcal:\/\//i.test(trimmed)) {
    return `https://${trimmed.slice("webcal://".length)}`;
  }
  if (/^https:\/\//i.test(trimmed)) {
    try {
      new URL(trimmed);
    } catch {
      throw new Error("URL .ics tidak valid");
    }
    return trimmed;
  }
  throw new Error("URL .ics harus menggunakan https:// atau webcal://");
}

function defaultRange(): { from: IsoDateTime; to: IsoDateTime } {
  const today = todayLocal();
  return {
    from: localDayBoundsUtc(addDays(today, -30)).startUtc,
    to: localDayBoundsUtc(addDays(today, 90)).endUtc,
  };
}

function parseLastAt(raw: string | null): IsoDateTime | null {
  if (!raw) return null;
  const ms = Date.parse(raw);
  return Number.isNaN(ms) ? null : (raw as IsoDateTime);
}

function isOfflineError(err: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return true;
  }
  if (err instanceof Error) {
    if (err.name === "AbortError" || err.name === "TimeoutError") return true;
    if (err instanceof TypeError) return true;
    return /offline|network|timed out|timeout|gagal mengambil/i.test(err.message);
  }
  return false;
}

function errorMessage(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  return message.trim().slice(0, 200);
}

export class IcsCalendarProvider implements CalendarProvider {
  readonly source: IcsSource;

  constructor(source: IcsSource) {
    this.source = source;
  }

  async isConfigured(): Promise<boolean> {
    const url = await getSetting(URL_KEYS[this.source]);
    return Boolean(url?.trim());
  }

  async fetchEvents(range: {
    from: IsoDateTime;
    to: IsoDateTime;
  }): Promise<NormalizedCalendarEvent[]> {
    const rawUrl = await getSetting(URL_KEYS[this.source]);
    const url = normalizeIcsUrl(rawUrl ?? "");
    const response = await fetch(url, {
      signal: AbortSignal.timeout(15_000),
    });
    const badStatus =
      typeof response.ok === "boolean"
        ? !response.ok
        : typeof response.status === "number" && response.status >= 400;
    if (badStatus) {
      throw new Error(
        `Respons HTTP ${response.status} saat mengambil feed .ics`,
      );
    }
    const text = await response.text();
    if (!text.includes("BEGIN:VCALENDAR")) {
      throw new Error("Respons bukan kalender ICS yang valid");
    }
    return parseIcsFeed(text, this.source, range);
  }
}

export function createIcsCalendarProvider(
  source: IcsSource,
): IcsCalendarProvider {
  return new IcsCalendarProvider(source);
}

export function createIcsSyncSource(source: IcsSource): SyncSource {
  const id = SYNC_IDS[source];
  const label = LABELS[source];
  const provider = new IcsCalendarProvider(source);
  const lastAtKey = `sync.${id}.last_at`;
  const lastErrorKey = `sync.${id}.last_error`;

  const readStatus = async (): Promise<{
    configured: boolean;
    lastSyncedAt: IsoDateTime | null;
    lastError: string | null;
  }> => {
    const [url, lastAt, lastError] = await Promise.all([
      getSetting(URL_KEYS[source]),
      getSetting(lastAtKey),
      getSetting(lastErrorKey),
    ]);
    return {
      configured: Boolean(url?.trim()),
      lastSyncedAt: parseLastAt(lastAt),
      lastError: lastError?.trim() ? lastError : null,
    };
  };

  const getStatus = async (): Promise<SyncSourceStatus> => {
    const { configured, lastSyncedAt, lastError } = await readStatus();
    if (!configured) {
      return { id, label, state: "not_configured", lastSyncedAt, lastError: null };
    }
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
    if (!before.configured) {
      return {
        id,
        label,
        state: "not_configured",
        lastSyncedAt: before.lastSyncedAt,
        lastError: null,
      };
    }
    const range = defaultRange();
    try {
      const events = await provider.fetchEvents(range);
      await upsertExternalEvents(source, events, range);
      const syncedAt = new Date().toISOString() as IsoDateTime;
      await setSetting(lastAtKey, syncedAt);
      await setSetting(lastErrorKey, "");
      invalidate.events();
      invalidate.sync();
      return { id, label, state: "ok", lastSyncedAt: syncedAt, lastError: null };
    } catch (err) {
      const offline = isOfflineError(err);
      const base = errorMessage(err) || "Sinkronisasi gagal";
      const message = offline
        ? base.startsWith("Offline")
          ? base
          : `Offline: ${base}`
        : base;
      try {
        await setSetting(lastErrorKey, message);
      } catch {
        // Status tetap dikembalikan walau pencatatan gagal.
      }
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
