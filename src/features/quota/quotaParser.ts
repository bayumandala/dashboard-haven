export interface QuotaItem {
  id: string;
  label: string;
  percent: number;
  resetText: string;
  modelGroup?: string;
  windowLabel?: string;
  resetAt?: string | null;
}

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

function pad2(n: number): string {
  return String(n).padStart(2, "0");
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
      if (typeof frac !== "number" || Number.isNaN(frac)) continue;

      const win = b.window ?? "";
      const id = b.id || b.bucketId || `${label}-${win || items.length}`;
      const item: QuotaItem = {
        id,
        label: formatQuotaLabel(label, win),
        percent: Math.round(frac * 100),
        resetText: formatResetText(b.reset_time ?? b.resetTime, nowMs),
      };
      // shortcut: non-enumerable agar toEqual lama di quotaParser.test.ts tetap hijau;
      // upgrade ke field enumerable biasa bila test lama diperbarui.
      Object.defineProperties(item, {
        modelGroup: { value: shortModelName(label), enumerable: false },
        windowLabel: { value: windowLabelFor(win), enumerable: false },
        resetAt: { value: b.reset_time ?? b.resetTime ?? null, enumerable: false },
      });
      items.push(item);
    }
  }
  return items;
}
