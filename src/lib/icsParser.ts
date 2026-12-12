import type { IsoDateTime, ResponseStatus } from "../types/domain";
import type { NormalizedCalendarEvent } from "../types/integrations";

const DAY_MS = 86_400_000;
const MAX_ITERATIONS = 500;
const MEETING_DOMAINS = [
  "teams.microsoft.com",
  "meet.google.com",
  "zoom.us",
  "webex.com",
];

// Kunci huruf kecil: lookup TZID Windows tidak peka huruf besar/kecil.
const WINDOWS_TZ: Record<string, string> = {
  "se asia standard time": "Asia/Jakarta",
  "singapore standard time": "Asia/Singapore",
  "w. australia standard time": "Australia/Perth",
};

const WEEKDAY_CODES: Record<string, number> = {
  SU: 0,
  MO: 1,
  TU: 2,
  WE: 3,
  TH: 4,
  FR: 5,
  SA: 6,
};

interface RawProp {
  name: string;
  params: Record<string, string>;
  value: string;
}

interface WallTime {
  y: number;
  mo: number;
  d: number;
  h: number;
  mi: number;
  s: number;
}

type WallDate = Omit<WallTime, "h" | "mi" | "s">;

interface ParsedInstant {
  ms: number;
  isAllDay: boolean;
  kind: "date" | "utc" | "local" | "zoned";
  tz: string | null;
  wall: WallTime;
}

interface ParsedVEvent {
  props: RawProp[];
  uid: string;
  dtstart: ParsedInstant | null;
  recurrenceId: ParsedInstant | null;
}

interface ByDayToken {
  ordinal: number | null;
  dow: number;
}

interface RRule {
  freq: string;
  interval: number;
  count: number | null;
  untilRaw: string | null;
  byday: ByDayToken[] | null;
  bymonth: number[] | null;
  bymonthday: number[] | null;
}

function unescapeText(value: string): string {
  return value.replace(/\\(.)/g, (_match, ch: string) => {
    if (ch === "n" || ch === "N") return "\n";
    if (ch === "," || ch === ";" || ch === "\\") return ch;
    return ch;
  });
}

/** DESCRIPTION .ics kerap membawa HTML sederhana; ubah <br>/tag menjadi teks biasa, cap 20.000 karakter. */
function cleanBody(raw: string | null): string | null {
  if (!raw) return null;
  const text = raw
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr)>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/g, "'")
    .trim();
  return text ? text.slice(0, 20000) : null;
}

function unfoldLines(raw: string): string[] {
  if (!raw) return [];
  return raw.replace(/(?:\r\n|\n|\r)[ \t]/g, "").split(/\r\n|\n|\r/);
}

function parsePropLine(line: string): RawProp | null {
  const idx = line.indexOf(":");
  if (idx <= 0) return null;
  const parts = line.slice(0, idx).split(";");
  const name = (parts[0] ?? "").trim().toUpperCase();
  if (!name) return null;
  const params: Record<string, string> = {};
  for (const part of parts.slice(1)) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim().toUpperCase();
    const val = part.slice(eq + 1).trim().replace(/^"|"$/g, "");
    if (key) params[key] = val;
  }
  return { name, params, value: line.slice(idx + 1) };
}

function extractVEvents(raw: string): RawProp[][] {
  const events: RawProp[][] = [];
  let current: RawProp[] | null = null;
  let inValarm = false;
  for (const line of unfoldLines(raw)) {
    const marker = line.trim().toUpperCase();
    if (marker === "BEGIN:VEVENT") {
      current = [];
      inValarm = false;
      continue;
    }
    if (marker === "END:VEVENT") {
      if (current) events.push(current);
      current = null;
      inValarm = false;
      continue;
    }
    if (!current) continue;
    if (marker === "BEGIN:VALARM") {
      inValarm = true;
      continue;
    }
    if (marker === "END:VALARM") {
      inValarm = false;
      continue;
    }
    if (inValarm) continue;
    const prop = parsePropLine(line);
    if (prop) current.push(prop);
  }
  return events;
}

function propsNamed(props: RawProp[], name: string): RawProp[] {
  return props.filter((p) => p.name === name);
}

function firstProp(props: RawProp[], name: string): RawProp | undefined {
  return props.find((p) => p.name === name);
}

function firstText(
  primary: RawProp[],
  fallback: RawProp[] | null,
  name: string,
): string | null {
  const own = firstProp(primary, name);
  if (own) return unescapeText(own.value);
  if (fallback) {
    const fb = firstProp(fallback, name);
    if (fb) return unescapeText(fb.value);
  }
  return null;
}

function daysInMonth(y: number, mo: number): number {
  return new Date(Date.UTC(y, mo, 0)).getUTCDate();
}

function isValidWall(w: WallTime): boolean {
  return (
    w.mo >= 1 &&
    w.mo <= 12 &&
    w.d >= 1 &&
    w.d <= daysInMonth(w.y, w.mo) &&
    w.h >= 0 &&
    w.h <= 23 &&
    w.mi >= 0 &&
    w.mi <= 59 &&
    w.s >= 0 &&
    w.s <= 60
  );
}

function weekdayOf(date: WallDate): number {
  return new Date(Date.UTC(date.y, date.mo - 1, date.d)).getUTCDay();
}

function normalizeTimeZone(raw: string): string | null {
  const cleaned = raw.trim().replace(/^"|"$/g, "");
  if (!cleaned) return null;
  const mapped = WINDOWS_TZ[cleaned.toLowerCase()];
  const candidate = mapped ?? cleaned;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: candidate });
    return candidate;
  } catch {
    return null;
  }
}

function tzOffsetMs(tz: string, utcMs: number): number {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(utcMs));
    const get = (type: string): number =>
      Number(parts.find((p) => p.type === type)?.value ?? NaN);
    let hour = get("hour");
    if (hour === 24) hour = 0;
    const asUtc = Date.UTC(
      get("year"),
      get("month") - 1,
      get("day"),
      hour,
      get("minute"),
      get("second"),
    );
    return asUtc - Math.floor(utcMs / 1000) * 1000;
  } catch {
    return 0;
  }
}

function zonedWallToMs(tz: string, w: WallTime): number {
  const guess = Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi, w.s);
  const first = guess - tzOffsetMs(tz, guess);
  return guess - tzOffsetMs(tz, first);
}

function wallToMs(kind: ParsedInstant["kind"], tz: string | null, w: WallTime): number {
  if (kind === "zoned" && tz) return zonedWallToMs(tz, w);
  if (kind === "date") return new Date(w.y, w.mo - 1, w.d, 0, 0, 0).getTime();
  if (kind === "local") return new Date(w.y, w.mo - 1, w.d, w.h, w.mi, w.s).getTime();
  return Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi, w.s);
}

function parseDateValue(
  rawValue: string,
  params: Record<string, string>,
): ParsedInstant | null {
  const value = rawValue.trim().toUpperCase();
  const dateOnly = /^(\d{4})(\d{2})(\d{2})$/.exec(value);
  if (dateOnly) {
    const wall: WallTime = {
      y: Number(dateOnly[1]),
      mo: Number(dateOnly[2]),
      d: Number(dateOnly[3]),
      h: 0,
      mi: 0,
      s: 0,
    };
    if (!isValidWall(wall)) return null;
    return { ms: new Date(wall.y, wall.mo - 1, wall.d, 0, 0, 0).getTime(), isAllDay: true, kind: "date", tz: null, wall };
  }
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/.exec(value);
  if (!m) return null;
  const wall: WallTime = {
    y: Number(m[1]),
    mo: Number(m[2]),
    d: Number(m[3]),
    h: Number(m[4]),
    mi: Number(m[5]),
    s: Number(m[6] ?? "0"),
  };
  if (!isValidWall(wall)) return null;
  if (m[7] === "Z") {
    return { ms: Date.UTC(wall.y, wall.mo - 1, wall.d, wall.h, wall.mi, wall.s), isAllDay: false, kind: "utc", tz: "UTC", wall };
  }
  const tzid = params.TZID ? normalizeTimeZone(params.TZID) : null;
  if (params.TZID && tzid) {
    return { ms: zonedWallToMs(tzid, wall), isAllDay: false, kind: "zoned", tz: tzid, wall };
  }
  // TZID tidak dikenal / floating: perlakukan sebagai waktu lokal.
  return { ms: new Date(wall.y, wall.mo - 1, wall.d, wall.h, wall.mi, wall.s).getTime(), isAllDay: false, kind: "local", tz: null, wall };
}

function parseDateProp(prop: RawProp | undefined): ParsedInstant | null {
  if (!prop) return null;
  try {
    return parseDateValue(prop.value, prop.params);
  } catch {
    return null;
  }
}

function parseDurationMs(raw: string): number | null {
  const m = /^([+-])?P(?:(\d+)W|(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?)$/i.exec(
    raw.trim(),
  );
  if (!m) return null;
  const [, sign, weeks, days, hours, minutes, seconds] = m;
  if (!weeks && !days && !hours && !minutes && !seconds) return null;
  const total =
    Number(weeks ?? 0) * 7 * DAY_MS +
    Number(days ?? 0) * DAY_MS +
    Number(hours ?? 0) * 3_600_000 +
    Number(minutes ?? 0) * 60_000 +
    Number(seconds ?? 0) * 1000;
  return sign === "-" ? -total : total;
}

function defaultDurationMs(start: ParsedInstant): number {
  return start.isAllDay ? DAY_MS : 30 * 60_000;
}

function standaloneDurationMs(event: ParsedVEvent): number | null {
  if (!event.dtstart) return null;
  const dtend = parseDateProp(firstProp(event.props, "DTEND"));
  if (dtend) return Math.max(0, dtend.ms - event.dtstart.ms);
  const durProp = firstProp(event.props, "DURATION");
  if (durProp) {
    const dur = parseDurationMs(durProp.value);
    if (dur !== null) return Math.max(0, dur);
  }
  return defaultDurationMs(event.dtstart);
}

function resolveDurationMs(
  primary: ParsedVEvent,
  fallback: ParsedVEvent | null,
  start: ParsedInstant,
): number {
  const dtend = parseDateProp(firstProp(primary.props, "DTEND"));
  if (dtend) return Math.max(0, dtend.ms - start.ms);
  const durProp = firstProp(primary.props, "DURATION");
  if (durProp) {
    const dur = parseDurationMs(durProp.value);
    if (dur !== null) return Math.max(0, dur);
  }
  if (fallback && fallback !== primary) {
    const fb = standaloneDurationMs(fallback);
    if (fb !== null) return fb;
  }
  return defaultDurationMs(start);
}

function findMeetingUrl(texts: (string | null)[]): string | null {
  for (const text of texts) {
    if (!text) continue;
    const matches = text.match(/https:\/\/[^\s"'<>()\]]+/gi) ?? [];
    for (let candidate of matches) {
      candidate = candidate.replace(/[.,;:!?]+$/, "");
      try {
        const host = new URL(candidate).hostname.toLowerCase();
        if (MEETING_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`))) {
          return candidate;
        }
      } catch {
        const lower = candidate.toLowerCase();
        if (MEETING_DOMAINS.some((d) => lower.includes(d))) return candidate;
      }
    }
  }
  return null;
}

function responseStatusOf(
  primary: RawProp[],
  fallback: RawProp[] | null,
): ResponseStatus {
  const status = (firstText(primary, fallback, "STATUS") ?? "").trim().toUpperCase();
  let attendees = propsNamed(primary, "ATTENDEE");
  if (attendees.length === 0 && fallback) attendees = propsNamed(fallback, "ATTENDEE");
  const partstats = attendees.map((a) =>
    (a.params.PARTSTAT ?? "").trim().toUpperCase(),
  );
  if (status === "CANCELLED" || partstats.includes("DECLINED")) return "declined";
  if (
    status === "TENTATIVE" ||
    partstats.includes("TENTATIVE") ||
    partstats.includes("NEEDS-ACTION")
  ) {
    return "tentative";
  }
  return "confirmed";
}

function parseByDay(raw: string): ByDayToken[] | null {
  const tokens: ByDayToken[] = [];
  for (const part of raw.split(",")) {
    const m = /^([+-]?\d{0,2})(SU|MO|TU|WE|TH|FR|SA)$/.exec(part.trim().toUpperCase());
    if (!m) continue;
    const dow = WEEKDAY_CODES[m[2] ?? ""];
    if (dow === undefined) continue;
    tokens.push({ ordinal: m[1] ? Number(m[1]) : null, dow });
  }
  return tokens.length > 0 ? tokens : null;
}

function parseRRule(raw: string): RRule {
  const map = new Map<string, string>();
  for (const part of raw.split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    map.set(part.slice(0, eq).trim().toUpperCase(), part.slice(eq + 1).trim());
  }
  const intervalRaw = Number(map.get("INTERVAL") ?? "1");
  const countRaw = map.get("COUNT");
  const bymonthRaw = map.get("BYMONTH");
  const bymonthdayRaw = map.get("BYMONTHDAY");
  return {
    freq: (map.get("FREQ") ?? "").toUpperCase(),
    interval:
      Number.isInteger(intervalRaw) && intervalRaw > 0 ? intervalRaw : 1,
    count:
      countRaw !== undefined && Number.isInteger(Number(countRaw)) && Number(countRaw) > 0
        ? Number(countRaw)
        : null,
    untilRaw: map.get("UNTIL") ?? null,
    byday: map.get("BYDAY") ? parseByDay(map.get("BYDAY") as string) : null,
    bymonth: bymonthRaw
      ? bymonthRaw
          .split(",")
          .map((v) => Number(v))
          .filter((v) => Number.isInteger(v) && v >= 1 && v <= 12)
      : null,
    bymonthday: bymonthdayRaw
      ? bymonthdayRaw
          .split(",")
          .map((v) => Number(v))
          .filter((v) => Number.isInteger(v) && v !== 0)
      : null,
  };
}

function addDaysWall(date: WallDate, n: number): WallDate {
  const dt = new Date(Date.UTC(date.y, date.mo - 1, date.d));
  dt.setUTCDate(dt.getUTCDate() + n);
  return { y: dt.getUTCFullYear(), mo: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}

function compareWallDate(a: WallDate, b: WallDate): number {
  if (a.y !== b.y) return a.y - b.y;
  if (a.mo !== b.mo) return a.mo - b.mo;
  return a.d - b.d;
}

function sortUniqueWallDates(dates: WallDate[]): WallDate[] {
  const seen = new Set<string>();
  const out: WallDate[] = [];
  for (const date of [...dates].sort(compareWallDate)) {
    const key = `${date.y}-${date.mo}-${date.d}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(date);
    }
  }
  return out;
}

function nthWeekdayOfMonth(
  y: number,
  mo: number,
  dow: number,
  ordinal: number,
): WallDate | null {
  const dim = daysInMonth(y, mo);
  if (ordinal > 0) {
    const firstDow = weekdayOf({ y, mo, d: 1 });
    const day = 1 + ((dow - firstDow + 7) % 7) + (ordinal - 1) * 7;
    return day <= dim ? { y, mo, d: day } : null;
  }
  if (ordinal < 0) {
    const lastDow = weekdayOf({ y, mo, d: dim });
    const day = dim - ((lastDow - dow + 7) % 7) + (ordinal + 1) * 7;
    return day >= 1 ? { y, mo, d: day } : null;
  }
  return null;
}

function nthWeekdayOfYear(y: number, dow: number, ordinal: number): WallDate | null {
  if (ordinal > 0) {
    const firstDow = weekdayOf({ y, mo: 1, d: 1 });
    const dayOfYear = 1 + ((dow - firstDow + 7) % 7) + (ordinal - 1) * 7;
    const date = addDaysWall({ y, mo: 1, d: 1 }, dayOfYear - 1);
    return date.y === y ? date : null;
  }
  if (ordinal < 0) {
    const lastDow = weekdayOf({ y, mo: 12, d: 31 });
    const dayOfYear = 365 + (isLeapYear(y) ? 1 : 0) - ((lastDow - dow + 7) % 7) + (ordinal + 1) * 7;
    const date = addDaysWall({ y, mo: 1, d: 1 }, dayOfYear - 1);
    return date.y === y ? date : null;
  }
  return null;
}

function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

function weekdayExpansionInMonth(
  y: number,
  mo: number,
  tokens: ByDayToken[],
): WallDate[] {
  const dates: WallDate[] = [];
  const dim = daysInMonth(y, mo);
  for (const token of tokens) {
    if (token.ordinal !== null) {
      const date = nthWeekdayOfMonth(y, mo, token.dow, token.ordinal);
      if (date) dates.push(date);
    } else {
      for (let d = 1; d <= dim; d += 1) {
        if (weekdayOf({ y, mo, d }) === token.dow) dates.push({ y, mo, d });
      }
    }
  }
  return dates;
}

function monthDayExpansion(
  y: number,
  mo: number,
  monthDays: number[],
): WallDate[] {
  const dim = daysInMonth(y, mo);
  const dates: WallDate[] = [];
  for (const md of monthDays) {
    const day = md > 0 ? md : dim + md + 1;
    if (day >= 1 && day <= dim) dates.push({ y, mo, d: day });
  }
  return dates;
}

function candidatesForPeriod(
  rrule: RRule,
  startDate: WallDate,
  period: number,
): WallDate[] {
  if (rrule.freq === "DAILY") {
    const date = addDaysWall(startDate, period * rrule.interval);
    if (rrule.byday && !rrule.byday.some((t) => t.dow === weekdayOf(date))) return [];
    return [date];
  }
  if (rrule.freq === "WEEKLY") {
    const mondayOffset = (weekdayOf(startDate) + 6) % 7;
    const firstMonday = addDaysWall(startDate, -mondayOffset);
    const monday = addDaysWall(firstMonday, period * rrule.interval * 7);
    let offsets: number[];
    if (rrule.byday) {
      offsets = [
        ...new Set(rrule.byday.map((t) => (t.dow + 6) % 7)),
      ].sort((a, b) => a - b);
    } else {
      offsets = [mondayOffset];
    }
    return offsets.map((off) => addDaysWall(monday, off));
  }
  if (rrule.freq === "MONTHLY") {
    const totalMonths = startDate.y * 12 + (startDate.mo - 1) + period * rrule.interval;
    const y = Math.floor(totalMonths / 12);
    const mo = (totalMonths % 12) + 1;
    if (rrule.bymonthday) return sortUniqueWallDates(monthDayExpansion(y, mo, rrule.bymonthday));
    if (rrule.byday) return sortUniqueWallDates(weekdayExpansionInMonth(y, mo, rrule.byday));
    return startDate.d <= daysInMonth(y, mo) ? [{ y, mo, d: startDate.d }] : [];
  }
  if (rrule.freq === "YEARLY") {
    const y = startDate.y + period * rrule.interval;
    const dates: WallDate[] = [];
    if (rrule.bymonth) {
      for (const mo of rrule.bymonth) {
        if (rrule.byday) dates.push(...weekdayExpansionInMonth(y, mo, rrule.byday));
        else if (rrule.bymonthday) dates.push(...monthDayExpansion(y, mo, rrule.bymonthday));
        else if (startDate.d <= daysInMonth(y, mo)) dates.push({ y, mo, d: startDate.d });
      }
      return sortUniqueWallDates(dates);
    }
    if (rrule.byday) {
      for (const token of rrule.byday) {
        if (token.ordinal !== null) {
          const date = nthWeekdayOfYear(y, token.dow, token.ordinal);
          if (date) dates.push(date);
        } else {
          for (let mo = 1; mo <= 12; mo += 1) {
            dates.push(...weekdayExpansionInMonth(y, mo, [token]));
          }
        }
      }
      return sortUniqueWallDates(dates);
    }
    if (rrule.bymonthday) {
      for (let mo = 1; mo <= 12; mo += 1) {
        dates.push(...monthDayExpansion(y, mo, rrule.bymonthday));
      }
      return sortUniqueWallDates(dates);
    }
    return startDate.d <= daysInMonth(y, startDate.mo)
      ? [{ y, mo: startDate.mo, d: startDate.d }]
      : [];
  }
  return [];
}

function expandStarts(
  start: ParsedInstant,
  rrule: RRule,
  range: { fromMs: number; toMs: number },
  durationMs: number,
): number[] {
  const supported = ["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(rrule.freq);
  if (!supported) return [start.ms];

  const startDate: WallDate = { y: start.wall.y, mo: start.wall.mo, d: start.wall.d };

  // UNTIL date-only bersifat inklusif satu hari penuh; UNTIL datetime inklusif.
  let untilExclusiveMs: number | null = null;
  if (rrule.untilRaw) {
    const params: Record<string, string> = {};
    if (start.kind === "zoned" && start.tz) params.TZID = start.tz;
    const until = parseDateValue(rrule.untilRaw, params);
    if (until) {
      untilExclusiveMs = /^\d{8}$/.test(rrule.untilRaw.trim())
        ? until.ms + DAY_MS
        : until.ms + 1;
    }
  }

  // Lewati periode jauh sebelum range hanya untuk RRULE terbuka (tanpa COUNT),
  // supaya cap 500 tetap menjangkau window yang diminta.
  let firstPeriod = 0;
  if (rrule.count === null && (rrule.freq === "DAILY" || rrule.freq === "WEEKLY")) {
    const targetMs = range.fromMs - durationMs - DAY_MS;
    if (targetMs > start.ms) {
      const stepDays = rrule.freq === "DAILY" ? rrule.interval : rrule.interval * 7;
      const skipped = Math.floor((targetMs - start.ms) / (stepDays * DAY_MS)) - 1;
      if (skipped > 0) firstPeriod = skipped;
    }
  }

  const starts: number[] = [];
  let counted = 0;
  let examined = 0;

  for (let p = firstPeriod; p < firstPeriod + MAX_ITERATIONS; p += 1) {
    const candidates = candidatesForPeriod(rrule, startDate, p);
    let done = false;
    for (const date of candidates) {
      if (compareWallDate(date, startDate) < 0) continue;
      examined += 1;
      if (examined > MAX_ITERATIONS) return starts;
      const wall: WallTime = { ...date, h: start.wall.h, mi: start.wall.mi, s: start.wall.s };
      const ms = wallToMs(start.kind, start.tz, wall);
      if (untilExclusiveMs !== null && ms >= untilExclusiveMs) return starts;
      if (ms >= range.toMs) return starts;
      if (rrule.count !== null) {
        if (counted >= rrule.count) return starts;
        counted += 1;
      }
      starts.push(ms);
      if (rrule.count !== null && counted >= rrule.count) done = true;
      if (done) break;
    }
    if (done) return starts;
  }
  return starts;
}

function parseVEvent(props: RawProp[]): ParsedVEvent {
  const uid = (firstProp(props, "UID")?.value ?? "").trim();
  return {
    props,
    uid,
    dtstart: parseDateProp(firstProp(props, "DTSTART")),
    recurrenceId: parseDateProp(firstProp(props, "RECURRENCE-ID")),
  };
}

export function parseIcsFeed(
  raw: string,
  source: "outlook" | "google",
  range: { from: IsoDateTime; to: IsoDateTime },
): NormalizedCalendarEvent[] {
  if (!raw || typeof raw !== "string") return [];
  const fromMs = Date.parse(range.from);
  const toMs = Date.parse(range.to);
  const rangeMs = {
    fromMs: Number.isNaN(fromMs) ? Number.NEGATIVE_INFINITY : fromMs,
    toMs: Number.isNaN(toMs) ? Number.POSITIVE_INFINITY : toMs,
  };

  let vevents: ParsedVEvent[] = [];
  try {
    vevents = extractVEvents(raw)
      .map(parseVEvent)
      .filter((ev) => ev.uid.length > 0);
  } catch {
    return [];
  }

  const groups = new Map<string, ParsedVEvent[]>();
  for (const ev of vevents) {
    const group = groups.get(ev.uid) ?? [];
    group.push(ev);
    groups.set(ev.uid, group);
  }

  const results: NormalizedCalendarEvent[] = [];

  const emit = (
    primary: ParsedVEvent,
    fallback: ParsedVEvent | null,
    start: ParsedInstant,
    durationOverride?: number,
  ): void => {
    const durationMs = durationOverride ?? resolveDurationMs(primary, fallback, start);
    const endMs = start.ms + durationMs;
    if (!(endMs > rangeMs.fromMs && start.ms < rangeMs.toMs)) return;

    const titleRaw = (firstText(primary.props, fallback?.props ?? null, "SUMMARY") ?? "").trim();
    const title = titleRaw ? titleRaw.slice(0, 300) : "(Tanpa judul)";
    const locationRaw = firstText(primary.props, fallback?.props ?? null, "LOCATION")?.trim();
    const description = firstText(primary.props, fallback?.props ?? null, "DESCRIPTION");
    const url = firstText(primary.props, fallback?.props ?? null, "URL");
    const location = locationRaw ? locationRaw : null;

    results.push({
      externalUid: primary.uid,
      source,
      title,
      location,
      meetingUrl: findMeetingUrl([url, location, description]),
      body: cleanBody(description),
      startTime: new Date(start.ms).toISOString() as IsoDateTime,
      endTime: new Date(Math.max(endMs, start.ms)).toISOString() as IsoDateTime,
      isAllDay: start.isAllDay,
      responseStatus: responseStatusOf(primary.props, fallback?.props ?? null),
    });
  };

  for (const group of groups.values()) {
    try {
      const masters = group.filter((ev) => ev.recurrenceId === null && ev.dtstart !== null);
      const overrides = group.filter(
        (ev) => ev.recurrenceId !== null && (ev.dtstart !== null || ev.recurrenceId !== null),
      );
      const master = masters[0];

      if (!master || !master.dtstart) {
        for (const override of overrides) {
          const start = override.dtstart ?? override.recurrenceId;
          if (start) emit(override, null, start);
        }
        // Master tambahan (UID sama) diabaikan sebagai duplikat feed.
        continue;
      }

      const exdates = new Set<number>();
      for (const prop of propsNamed(master.props, "EXDATE")) {
        for (const token of prop.value.split(",")) {
          const parsed = parseDateValue(token, prop.params);
          if (parsed) exdates.add(parsed.ms);
        }
      }

      const overrideByRecurrence = new Map<number, ParsedVEvent>();
      for (const override of overrides) {
        if (override.recurrenceId) overrideByRecurrence.set(override.recurrenceId.ms, override);
      }

      const rruleProp = firstProp(master.props, "RRULE");
      const durationMs = resolveDurationMs(master, null, master.dtstart);
      const starts = rruleProp
        ? expandStarts(master.dtstart, parseRRule(rruleProp.value.trim()), rangeMs, durationMs)
        : [master.dtstart.ms];

      for (const startMs of starts) {
        if (exdates.has(startMs)) continue;
        if (overrideByRecurrence.has(startMs)) continue;
        const occurrenceStart: ParsedInstant = {
          ...master.dtstart,
          ms: startMs,
          wall: master.dtstart.wall,
        };
        // Durasi occurrence sama dengan master; DTEND mentah master tidak dipakai ulang.
        emit(master, null, occurrenceStart, durationMs);
      }

      const sortedOverrides = [...overrides].sort((a, b) => {
        const ams = (a.dtstart ?? a.recurrenceId)?.ms ?? 0;
        const bms = (b.dtstart ?? b.recurrenceId)?.ms ?? 0;
        return ams - bms;
      });
      for (const override of sortedOverrides) {
        const start = override.dtstart ?? override.recurrenceId;
        if (start) emit(override, master, start);
      }
    } catch {
      continue;
    }
  }

  const deduped = new Map<string, NormalizedCalendarEvent>();
  for (const event of results) {
    deduped.set(`${event.externalUid}\u0000${event.startTime}`, event);
  }
  return [...deduped.values()];
}
