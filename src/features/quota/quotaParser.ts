export interface QuotaItem {
  id: string;
  label: string;
  percent: number;
  remainingFraction: number;
  usedPercent: number;
  windowDurationMs: number | null;
  resetText: string;
  modelGroup?: string;
  windowLabel?: string;
  resetAt?: string | null;
}

export type QuotaPaceStatus = "on_track" | "over_pace" | "exhausted";

export interface QuotaPace {
  usedFraction: number;
  elapsedFraction: number;
  status: QuotaPaceStatus;
  runsOutAtMs: number | null;
  statusText: string | null;
  compactStatusText: string | null;
}

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;
const MIN_ELAPSED_FOR_PACE_MS = 60_000;
const MIN_USED_FOR_PACE = 0.005;

interface RawBucket {
  id?: string;
  bucketId?: string;
  window?: string;
  remaining_fraction?: number;
  remainingFraction?: number;
  remaining?: { remainingFraction?: number };
  reset_time?: string;
  resetTime?: string;
}

interface RawGroup {
  name?: string;
  displayName?: string;
  buckets?: RawBucket[];
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS_ID = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

function windowDurationFor(win: string): number | null {
  const normalized = win.trim().toLowerCase();
  if (normalized === "5h") return 5 * HOUR_MS;
  if (normalized === "weekly") return 7 * DAY_MS;
  return null;
}

export function isGeminiQuota(item: QuotaItem): boolean {
  return /^gemini/i.test(item.modelGroup ?? item.label);
}

export function sortQuotaItems(items: QuotaItem[]): QuotaItem[] {
  const rank = (item: QuotaItem): number => {
    const isGemini = isGeminiQuota(item);
    const win = (item.windowLabel ?? "").toLowerCase();
    const winRank = win === "5h" ? 0 : win === "weekly" ? 1 : 2;
    return (isGemini ? 0 : 10) + winRank;
  };
  return [...items].sort((a, b) => rank(a) - rank(b));
}

export function formatTimeShort(ms: number, includeWeekday: boolean): string {
  const d = new Date(ms);
  const hhmm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  return includeWeekday ? `${WEEKDAYS_ID[d.getDay()]} ${hhmm}` : hhmm;
}

export function formatResetPaceText(item: QuotaItem, nowMs = Date.now()): string {
  if (!item.resetAt) return "-";
  const targetMs = Date.parse(item.resetAt);
  if (Number.isNaN(targetMs)) return "-";

  const diffMs = Math.max(0, targetMs - nowMs);
  if ((item.windowLabel ?? "").toLowerCase() === "5h" || diffMs < DAY_MS) {
    const diffMin = Math.floor(diffMs / 60_000);
    const hours = Math.floor(diffMin / 60);
    const mins = diffMin % 60;
    const parts: string[] = [];
    if (hours > 0) parts.push(`${hours}j`);
    if (mins > 0 || parts.length === 0) parts.push(`${mins}m`);
    return `reset dlm ${parts.join(" ")}`;
  }

  return `reset ${formatTimeShort(targetMs, true)}`;
}

export function formatUpdatedRelative(updatedAt: number, nowMs = Date.now()): string | null {
  if (!updatedAt || !Number.isFinite(updatedAt)) return null;
  const diffSec = Math.max(0, Math.floor((nowMs - updatedAt) / 1000));
  if (diffSec < 60) return "Baru diperbarui";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Diperbarui ${diffMin} mnt lalu`;
  const diffHr = Math.floor(diffMin / 60);
  return `Diperbarui ${diffHr} jam lalu`;
}

export function computeQuotaPace(item: QuotaItem, nowMs = Date.now()): QuotaPace | null {
  if (!item.windowDurationMs || !item.resetAt) return null;
  const resetMs = Date.parse(item.resetAt);
  if (Number.isNaN(resetMs)) return null;

  const windowStartMs = resetMs - item.windowDurationMs;
  const elapsedMs = nowMs - windowStartMs;
  if (elapsedMs <= 0 || elapsedMs >= item.windowDurationMs) return null;

  const remaining = clamp01(item.remainingFraction);
  const usedFraction = clamp01(1 - remaining);
  const elapsedFraction = clamp01(elapsedMs / item.windowDurationMs);

  if (remaining <= 0) {
    return {
      usedFraction: 1,
      elapsedFraction,
      status: "exhausted",
      runsOutAtMs: null,
      statusText: "Kuota habis",
      compactStatusText: "Habis",
    };
  }

  if (usedFraction < MIN_USED_FOR_PACE || elapsedMs < MIN_ELAPSED_FOR_PACE_MS) {
    return {
      usedFraction,
      elapsedFraction,
      status: "on_track",
      runsOutAtMs: null,
      statusText: "Aman sampai reset",
      compactStatusText: "Aman",
    };
  }

  const timeToEmptyMs = elapsedMs * (remaining / usedFraction);
  const runsOutAtMs = nowMs + timeToEmptyMs;

  if (runsOutAtMs < resetMs) {
    const isSameDay =
      new Date(runsOutAtMs).toDateString() === new Date(nowMs).toDateString();
    const when = formatTimeShort(runsOutAtMs, !isSameDay);
    return {
      usedFraction,
      elapsedFraction,
      status: "over_pace",
      runsOutAtMs,
      statusText: `Habis sekitar ${when} di pace ini`,
      compactStatusText: `Habis ~${when}`,
    };
  }

  return {
    usedFraction,
    elapsedFraction,
    status: "on_track",
    runsOutAtMs: null,
    statusText: "Aman sampai reset",
    compactStatusText: "Aman",
  };
}

export function formatResetText(resetTime?: string, nowMs = Date.now()): string {
  if (!resetTime) return "-";

  const target = new Date(resetTime);
  const targetMs = target.getTime();
  if (Number.isNaN(targetMs)) return "-";

  const datePart = `${target.getDate()} ${MONTHS[target.getMonth()]} ${pad2(target.getHours())}:${pad2(target.getMinutes())}`;
  const diffMin = Math.max(0, Math.floor((targetMs - nowMs) / 60_000));
  if (diffMin === 0) return datePart;

  const days = Math.floor(diffMin / 1440);
  const hours = Math.floor((diffMin % 1440) / 60);
  const mins = diffMin % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days} hr`);
  if (hours > 0) parts.push(`${hours} jam`);
  if (mins > 0 || parts.length === 0) parts.push(`${mins} mnt`);

  return `${datePart} (${parts.join(" ")})`;
}

function shortModelName(groupName: string): string {
  return /^gemini/i.test(groupName)
    ? "Gemini"
    : /^claude/i.test(groupName)
      ? "Claude"
      : groupName;
}

function windowLabelFor(win: string): string {
  if (!win) return "Default";
  return win.toLowerCase() === "weekly" ? "Weekly" : win;
}

function formatQuotaLabel(groupName: string, win: string): string {
  const shortModel = shortModelName(groupName);
  if (!win) return shortModel;
  return `${shortModel} - ${windowLabelFor(win)}`;
}

export function parseAgyQuota(payload: unknown, nowMs = Date.now()): QuotaItem[] {
  if (!payload || typeof payload !== "object") return [];
  const root = payload as Record<string, unknown>;
  const resp = root.response as Record<string, unknown> | undefined;
  const cmd = root.command as Record<string, unknown> | undefined;
  const cmdData = cmd?.data as Record<string, unknown> | undefined;

  const groups = (root.groups ?? resp?.groups ?? cmdData?.groups) as RawGroup[] | undefined;
  if (!Array.isArray(groups)) return [];

  const items: QuotaItem[] = [];
  for (const g of groups) {
    const label = g.displayName || g.name || "Unknown";
    for (const b of g.buckets ?? []) {
      const frac =
        b.remaining_fraction ?? b.remainingFraction ?? b.remaining?.remainingFraction;
      if (typeof frac !== "number" || !Number.isFinite(frac)) continue;

      const win = b.window ?? "";
      const id = b.id || b.bucketId || `${label}-${win || items.length}`;
      const remainingFraction = clamp01(frac);
      items.push({
        id,
        label: formatQuotaLabel(label, win),
        percent: Math.round(remainingFraction * 100),
        remainingFraction,
        usedPercent: Math.round((1 - remainingFraction) * 100),
        windowDurationMs: windowDurationFor(win),
        resetText: formatResetText(b.reset_time ?? b.resetTime, nowMs),
        modelGroup: shortModelName(label),
        windowLabel: windowLabelFor(win),
        resetAt: b.reset_time ?? b.resetTime ?? null,
      });
    }
  }
  return items;
}
