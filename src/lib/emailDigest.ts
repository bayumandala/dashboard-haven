import type { EmailCategory, IsoDateTime } from "../types/domain";
import type { RawEmail } from "../types/integrations";

export interface ProcessedEmailDigest {
  entryId: string;
  conversationId: string | null;
  unread?: boolean | null;
  threadCount: number;
  senderName: string;
  senderEmail: string | null;
  subject: string;
  receivedAt: IsoDateTime;
  category: EmailCategory;
  extractiveSummary: string;
  cleanedBody: string;
}

export const MAX_CLEANED_BODY = 8000;
const MAX_SUMMARY = 280;
const ACTION_THRESHOLD = 3;

// Kamus frasa permintaan/approval/tenggat ID & EN (dicocokkan pada teks lowercase, spasi dinormalkan).
const ACTION_PHRASES = [
  "mohon review",
  "mohon approval",
  "mohon persetujuan",
  "mohon konfirmasi",
  "mohon bantuan",
  "mohon segera",
  "mohon kirim",
  "mohon periksa",
  "mohon diperiksa",
  "mohon cek",
  "mohon ditinjau",
  "mohon ditindaklanjuti",
  "mohon balas",
  "mohon lengkapi",
  "mohon update",
  "mohon feedback",
  "mohon masukan",
  "mohon input",
  "tolong kirim",
  "tolong review",
  "tolong periksa",
  "tolong cek",
  "tolong balas",
  "tolong bantu",
  "minta tolong",
  "harap kirim",
  "harap review",
  "harap konfirmasi",
  "harap periksa",
  "harap balas",
  "harap ditinjau",
  "perlu tindakan",
  "tindakan diperlukan",
  "tindak lanjut",
  "ditindaklanjuti",
  "harus diselesaikan",
  "harus dikirim",
  "harus selesai",
  "paling lambat",
  "selambat-lambatnya",
  "selambatnya",
  "jatuh tempo",
  "batas waktu",
  "tenggat waktu",
  "segera kirim",
  "segera selesaikan",
  "action required",
  "your action is required",
  "please review",
  "kindly review",
  "please confirm",
  "kindly confirm",
  "please approve",
  "kindly approve",
  "approval needed",
  "approval required",
  "please send",
  "kindly send",
  "please reply",
  "kindly reply",
  "please provide",
  "please advise",
  "please complete",
  "please check",
  "please update",
  "need your input",
  "need your approval",
  "need your feedback",
  "review required",
  "decision needed",
  "decision is needed",
  "follow up required",
  "requires your attention",
  "require your attention",
  "as soon as possible",
] as const;

// Kata tunggal yang cukup kuat menandai permintaan/tenggat.
const ACTION_WORDS = ["mohon", "tolong", "segera", "deadline", "urgent", "asap", "tenggat"] as const;

const DECISION_WORDS = [
  "diputuskan",
  "disetujui",
  "disepakati",
  "ditunda",
  "dibatalkan",
  "dijadwalkan",
  "keputusan",
  "decided",
  "approved",
  "postponed",
  "cancelled",
  "canceled",
  "scheduled",
] as const;

function normalizeForMatch(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ");
}

function hasActionSignal(normalizedText: string): boolean {
  if (ACTION_PHRASES.some((phrase) => normalizedText.includes(phrase))) return true;
  return ACTION_WORDS.some((word) =>
    new RegExp(`\\b${word}\\b`).test(normalizedText),
  );
}

const GREETING_RE =
  /^(dear|hello|hi|hallo|halo|hai|good\s+(morning|afternoon|evening)|selamat\s+(pagi|siang|sore|malam)|yth\.?|kepada\s+yth\.?)\b/i;

function stripLeadingGreetingClause(text: string): string {
  return text.replace(
    /^(dear|hello|hi|hallo|halo|hai|good\s+(morning|afternoon|evening)|selamat\s+(pagi|siang|sore|malam)|yth\.?|kepada\s+yth\.?)\b[^.!?\n]{0,80}?,\s+/i,
    "",
  );
}

function isPureGreetingLine(trimmed: string): boolean {
  if (!trimmed || trimmed.length > 90) return false;
  if (!GREETING_RE.test(trimmed)) return false;
  // Baris sapaan murni: tanpa titik kalimat (selain singkatan "Yth.").
  const withoutYth = trimmed.replace(/yth\./gi, "");
  if (/[.!?]/.test(withoutYth)) return false;
  return /[,:\uFF01!]?\s*$/.test(trimmed) || trimmed.split(/\s+/).length <= 6;
}

function isOriginalMessageMarker(trimmed: string): boolean {
  return /^-{2,}\s*original message\s*-{2,}/i.test(trimmed) || /^original message\s*:?$/i.test(trimmed);
}

const QUOTED_HEADER_KEYS = [
  "sent:",
  "terkirim:",
  "to:",
  "kepada:",
  "cc:",
  "subject:",
  "subjek:",
  "perihal:",
  "date:",
  "tanggal:",
] as const;

function isQuotedHeaderStart(lines: string[], index: number): boolean {
  const trimmed = (lines[index] ?? "").trim();
  if (/^on\b.+\bwrote\s*:?\s*$/i.test(trimmed)) return true;
  const isFrom = /^(from|dari)\s*:/i.test(trimmed);
  const isSent = /^(sent|terkirim)\s*:/i.test(trimmed);
  if (!isFrom && !isSent) return false;
  const lookahead = lines
    .slice(index + 1, index + 5)
    .map((line) => line.trim().toLowerCase())
    .join("\n");
  return QUOTED_HEADER_KEYS.some((key) => lookahead.includes(key));
}

function isDisclaimerLine(trimmed: string): boolean {
  const lower = trimmed.toLowerCase();
  if (
    lower.includes("confidentiality notice") ||
    lower.includes("pemberitahuan kerahasiaan") ||
    lower.includes("notice of confidentiality") ||
    lower.includes("privileged and confidential") ||
    lower.includes("pesan ini bersifat rahasia") ||
    lower.includes("email ini bersifat rahasia") ||
    lower.includes("e-mail ini bersifat rahasia") ||
    lower.includes("intended solely for") ||
    lower.includes("dimaksudkan hanya untuk")
  ) {
    return true;
  }
  if (/^disclaimer\s*:/i.test(trimmed)) return true;
  if (/^confidentiality\s*:/i.test(trimmed)) return true;
  if (/this (e-?mail|message) (is|contains)\b[^.]{0,100}confidential/i.test(trimmed)) return true;
  if (/informasi (dalam|pada) (email|pesan) ini[^.]{0,100}rahasia/i.test(trimmed)) return true;
  return false;
}

const CLOSING_RE =
  /^(best regards|kind regards|warm regards|warmest regards|with regards|best wishes|regards|sincerely|thank you|thanks|terima kasih|salam( hangat)?|hormat kami|hormat saya|cheers|best)\b[^.!?]{0,50}[,\.]?\s*$/i;

function restLooksLikeSignature(lines: string[], index: number): boolean {
  const rest = lines
    .slice(index + 1)
    .map((line) => line.trim())
    .filter((line) => line !== "" && !isDisclaimerLine(line));
  if (rest.length === 0) return true;
  if (rest.length > 8) return false;
  // Sisa berisi paragraf kalimat panjang -> itu konten, bukan signature.
  return !rest.some((line) => line.length > 80 && /[.!?]\s*$/.test(line));
}

export function stripCorporateNoise(rawBody: string): string {
  const lines = rawBody.replace(/\r\n?/g, "\n").split("\n");
  const kept: string[] = [];
  let seenContent = false;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    const trimmed = line.trim();

    // Garis kutipan reply.
    if (trimmed.startsWith(">")) continue;

    // Penanda awal blok quoted reply / header kutipan.
    if (isOriginalMessageMarker(trimmed)) break;
    if (isQuotedHeaderStart(lines, i)) break;
    if (/^[{_}-]{5,}\s*$/.test(trimmed)) {
      const nextNonBlank = lines.findIndex(
        (l, idx) => idx > i && l.trim() !== "",
      );
      if (nextNonBlank > i && isQuotedHeaderStart(lines, nextNonBlank)) break;
    }

    // Legal disclaimer di footer.
    if (isDisclaimerLine(trimmed)) break;

    // Delimiter signature RFC & signature mobile.
    if (trimmed === "--" || trimmed === "-- ") break;
    if (/^sent from my (iphone|android|ipad)\b/i.test(trimmed)) break;

    // Salam penutup + signature setelahnya.
    if (seenContent && trimmed && CLOSING_RE.test(trimmed) && restLooksLikeSignature(lines, i)) {
      break;
    }

    if (!seenContent && trimmed) {
      if (isPureGreetingLine(trimmed)) continue;
      const withoutGreeting = stripLeadingGreetingClause(line.trimStart());
      kept.push(withoutGreeting);
      seenContent = true;
      continue;
    }

    kept.push(line);
    if (trimmed) seenContent = true;
  }

  return kept
    .join("\n")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// Untuk konteks AI: buang disclaimer/signature, tapi riwayat reply (From:/Original Message/>) dipertahankan.
export function cleanBodyForAi(rawBody: string): string {
  const lines = rawBody.replace(/\r\n?/g, "\n").split("\n");
  const kept: string[] = [];
  let seenContent = false;
  let skippingBlock = false;

  const isHistoryLine = (trimmed: string): boolean =>
    trimmed.startsWith(">") ||
    isOriginalMessageMarker(trimmed) ||
    /^(from|dari)\s*:/i.test(trimmed);

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    const trimmed = line.trim();

    if (skippingBlock) {
      if (!trimmed || isHistoryLine(trimmed)) skippingBlock = false;
      else continue;
    }

    if (isDisclaimerLine(trimmed)) {
      skippingBlock = true;
      continue;
    }
    if (trimmed === "--" || trimmed === "-- ") {
      skippingBlock = true;
      continue;
    }
    if (/^sent from my (iphone|android|ipad)\b/i.test(trimmed)) continue;

    if (seenContent && trimmed && CLOSING_RE.test(trimmed)) {
      // Signature hanya bila baris berikut (sampai blank/riwayat) pendek, bukan paragraf konten.
      const segment: string[] = [];
      for (let j = i + 1; j < lines.length; j += 1) {
        const next = (lines[j] ?? "").trim();
        if (!next || isHistoryLine(next)) break;
        segment.push(next);
        if (segment.length > 6) break;
      }
      const looksLikeSignature =
        segment.length <= 6 &&
        !segment.some((l) => l.length > 80 && /[.!?]\s*$/.test(l));
      if (looksLikeSignature) {
        skippingBlock = true;
        continue;
      }
    }

    if (!seenContent && trimmed && !trimmed.startsWith(">")) {
      if (isPureGreetingLine(trimmed)) continue;
      kept.push(stripLeadingGreetingClause(line.trimStart()));
      seenContent = true;
      continue;
    }

    kept.push(line);
    if (trimmed) seenContent = true;
  }

  return kept
    .join("\n")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function classifyEmail(
  email: RawEmail,
  cleanedBody: string,
  userEmail?: string | null,
): EmailCategory {
  // Prioritas 1 — Schedule dari metadata native Outlook.
  if (
    email.messageClass?.toLowerCase().startsWith("ipm.schedule.meeting") ||
    email.hasCalendarAttachment === true
  ) {
    return "Schedule";
  }

  // Prioritas 2 — skor berbobot Action vs FYI.
  let score = 0;
  const needle = userEmail?.trim().toLowerCase();
  if (needle) {
    if (email.to?.toLowerCase().includes(needle)) score += 2;
    else if (email.cc?.toLowerCase().includes(needle)) score += 1;
  }
  if (email.flagStatus > 0) score += 3;
  if (email.importance === 2) score += 2;

  const text = normalizeForMatch(`${email.subject ?? ""}\n${cleanedBody ?? ""}`);
  if (text.includes("?")) score += 1;
  if (hasActionSignal(text)) score += 3;

  return score >= ACTION_THRESHOLD ? "Action" : "FYI";
}

function splitSentences(body: string): string[] {
  const flat = body.replace(/\s+/g, " ").trim();
  if (!flat) return [];
  // Lindungi angka desimal "15.00" dari pemecahan kalimat.
  const protectedFlat = flat.replace(/(\d)\.(\d)/g, "$1\u0001$2");
  const matches = protectedFlat.match(/[^.!?]+[.!?]+["')\]]*|[^.!?]+$/g) ?? [];
  return matches
    .map((s) => s.replace(/\u0001/g, ".").trim())
    .filter((s) => s.length > 0);
}

function isFillerSentence(sentence: string): boolean {
  const trimmed = sentence.trim();
  if (!trimmed) return true;
  if (/^(terima kasih|thank you|thanks)[\s,.!]*$/i.test(trimmed)) return true;
  if (GREETING_RE.test(trimmed) && trimmed.split(/\s+/).length <= 5 && !/[.!?]\s+\S/.test(trimmed)) {
    // Sapaan murni tanpa klausa lanjutan di kalimat yang sama.
    if (!/,\s+\S/.test(trimmed)) return true;
  }
  return false;
}

interface ScoredSentence {
  index: number;
  text: string;
  score: number;
}

function scoreSentence(sentence: string): number {
  const lower = normalizeForMatch(sentence);
  let score = 0;
  if (hasActionSignal(lower)) score += 3;
  if (/^(mohon|tolong|harap|please|kindly)\b/.test(lower.trim())) score += 2;
  if (sentence.includes("?")) score += 2;
  if (/\d/.test(sentence)) score += 2;
  if (DECISION_WORDS.some((word) => new RegExp(`\\b${word}\\b`).test(lower))) score += 3;
  return score;
}

function truncateSummary(text: string): string {
  if (text.length <= MAX_SUMMARY) return text;
  const cut = text.slice(0, MAX_SUMMARY - 1);
  const lastSpace = cut.lastIndexOf(" ");
  const base = (lastSpace > 0 ? cut.slice(0, lastSpace) : cut).trimEnd();
  return `${base}…`;
}

export function extractSummary(cleanedBody: string, subject: string): string {
  const sentences = splitSentences(cleanedBody ?? "")
    .map((sentence) => stripLeadingGreetingClause(sentence).trim())
    .filter((sentence) => sentence.length > 0);

  if (sentences.length === 0) {
    return truncateSummary((subject ?? "").trim());
  }

  const scored: ScoredSentence[] = sentences
    .map((text, index) => ({ index, text, score: scoreSentence(text) }))
    .filter((s) => !isFillerSentence(s.text));

  if (scored.length === 0) {
    return truncateSummary(sentences[0] ?? (subject ?? "").trim());
  }

  const ranked = [...scored].sort((a, b) => b.score - a.score || a.index - b.index);
  const best = ranked[0] as ScoredSentence;
  const chosen: ScoredSentence[] = [best];

  if (best.score > 0) {
    const second = ranked.find((s) => s.index !== best.index && s.score >= 3);
    if (second) chosen.push(second);
  }

  chosen.sort((a, b) => a.index - b.index);
  let summary = chosen.map((s) => s.text).join(" ");
  if (summary.length > MAX_SUMMARY && chosen.length > 1) {
    summary = best.text;
  }
  return truncateSummary(summary);
}

function receivedTime(email: RawEmail): number {
  const ms = Date.parse(email.receivedAt);
  return Number.isNaN(ms) ? Number.NEGATIVE_INFINITY : ms;
}

export function buildEmailDigests(
  rawEmails: RawEmail[],
  userEmail?: string | null,
): ProcessedEmailDigest[] {
  const groups = new Map<string, RawEmail[]>();
  for (const email of rawEmails) {
    // Setiap email menjadi digest tersendiri; thread tidak dikelompokkan lagi.
    const key = `entry:${email.entryId}`;
    const group = groups.get(key);
    if (group) group.push(email);
    else groups.set(key, [email]);
  }

  const digests: ProcessedEmailDigest[] = [];
  for (const group of groups.values()) {
    let latest = group[0] as RawEmail;
    for (const email of group) {
      if (
        receivedTime(email) > receivedTime(latest) ||
        (receivedTime(email) === receivedTime(latest) &&
          String(email.receivedAt) > String(latest.receivedAt))
      ) {
        latest = email;
      }
    }
    // Lapis 1 (klasifikasi & ringkasan ekstraktif) hanya dari email terakhir.
    const layer1Body = stripCorporateNoise(latest.bodyText ?? "");
    digests.push({
      entryId: latest.entryId,
      unread: latest.unread,
      conversationId: latest.conversationId ?? null,
      threadCount: group.length,
      senderName: latest.senderName ?? "",
      senderEmail: latest.senderEmail ?? null,
      subject: latest.subject ?? "",
      receivedAt: latest.receivedAt,
      category: classifyEmail(latest, layer1Body, userEmail),
      extractiveSummary: extractSummary(layer1Body, latest.subject ?? ""),
      cleanedBody: cleanBodyForAi(latest.bodyText ?? "").slice(0, MAX_CLEANED_BODY),
    });
  }

  digests.sort((a, b) => {
    const diff = Date.parse(b.receivedAt) - Date.parse(a.receivedAt);
    if (!Number.isNaN(diff) && diff !== 0) return diff;
    return String(b.receivedAt).localeCompare(String(a.receivedAt));
  });
  return digests;
}
