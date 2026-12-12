export interface MaskResult {
  maskedText: string;
  replacements: Record<string, string>;
  stats: { emails: number; phones: number; amounts: number; keywords: number };
}

type TokenPrefix = "EMAIL" | "TELP" | "NOMINAL" | "ENTITAS";

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

// Currency prefix (Rp/IDR/USD/$), number+scale (juta/miliar/ribu), or bare
// thousand-separated format (1.500.000 / 1,500,000).
const AMOUNT_RE =
  /(?<![\p{L}\p{N}_])(?:(?:Rp|IDR|USD)(?![\p{L}])|\$)\s*\d(?:[\d.,]*\d)?|(?<![\p{L}\p{N}_])\d[\d.,]*\s*(?:juta|miliar|ribu)(?![\p{L}\p{N}_])|(?<![\p{L}\p{N}_])\d{1,3}(?:[.,]\d{3})+(?:[.,]\d+)?(?![.,]?\d)/giu;

// Grouped phone (+62 ..., 08..., +1 (415) 555-0132), or bare 9-15 digit run.
// Digit count is validated in the replacer so dates etc. stay untouched.
const PHONE_RE =
  /(?<![\p{L}\p{N}_])(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?){2,4}\d{2,4}(?![\p{L}\p{N}_])|(?<![\p{L}\p{N}_])\+\d{9,15}(?![\p{L}\p{N}_])|(?<![\p{L}\p{N}_])\d{9,15}(?![\p{L}\p{N}_])/giu;

const TOKEN_RE = /\[(EMAIL|TELP|NOMINAL|ENTITAS)_\d+\]/g;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function maskSensitiveText(input: string, customKeywords: string[]): MaskResult {
  const replacements: Record<string, string> = {};
  const stats = { emails: 0, phones: 0, amounts: 0, keywords: 0 };
  const counters: Record<TokenPrefix, number> = {
    EMAIL: 0,
    TELP: 0,
    NOMINAL: 0,
    ENTITAS: 0,
  };
  const tokenByKey = new Map<string, string>();

  function tokenFor(prefix: TokenPrefix, key: string, original: string): string {
    const mapKey = `${prefix}:${key}`;
    const existing = tokenByKey.get(mapKey);
    if (existing) return existing;
    counters[prefix] += 1;
    const token = `[${prefix}_${counters[prefix]}]`;
    tokenByKey.set(mapKey, token);
    replacements[token] = original;
    return token;
  }

  let text = input;

  // 1. Custom keywords: longest first, case-insensitive, boundary-safe.
  const seenKeywords = new Set<string>();
  const keywords = customKeywords
    .map((k) => k.trim())
    .filter((k) => k.length > 0)
    .filter((k) => {
      const lower = k.toLowerCase();
      if (seenKeywords.has(lower)) return false;
      seenKeywords.add(lower);
      return true;
    })
    .sort((a, b) => b.length - a.length);

  for (const keyword of keywords) {
    const re = new RegExp(
      `(?<![\\p{L}\\p{N}_])${escapeRegExp(keyword)}(?![\\p{L}\\p{N}_])`,
      "giu",
    );
    text = text.replace(re, (match) => {
      stats.keywords += 1;
      return tokenFor("ENTITAS", match.toLowerCase(), match);
    });
  }

  // 2. Emails.
  text = text.replace(EMAIL_RE, (match) => {
    stats.emails += 1;
    return tokenFor("EMAIL", match.toLowerCase(), match);
  });

  // 3. Amounts / financial figures.
  text = text.replace(AMOUNT_RE, (match) => {
    stats.amounts += 1;
    return tokenFor("NOMINAL", match, match);
  });

  // 4. Phone numbers (9-15 digits after removing separators).
  text = text.replace(PHONE_RE, (match) => {
    const digits = match.replace(/\D/g, "");
    if (digits.length < 9 || digits.length > 15) return match;
    stats.phones += 1;
    return tokenFor("TELP", match, match);
  });

  return { maskedText: text, replacements, stats };
}

export function unmaskSensitiveText(text: string, replacements: Record<string, string>): string {
  return text.replace(TOKEN_RE, (token) => replacements[token] ?? token);
}

export function buildMaskedSummaryPrompt(params: {
  senderName: string;
  subject: string;
  body: string;
  customKeywords: string[];
}): { prompt: string; mask: MaskResult } {
  const combined = `Pengirim: ${params.senderName}\nSubjek: ${params.subject}\n\n${params.body}`;
  const mask = maskSensitiveText(combined, params.customKeywords);
  const hasTokens = Object.keys(mask.replacements).length > 0;
  const prompt = [
    "Baca seluruh riwayat thread email berikut untuk memahami konteks, lalu fokus review inti dan maksud email terakhir (bagian [Email Terakhir] bila ada) dalam Bahasa Indonesia.",
    "Aturan wajib:",
    "- Tanpa kalimat pembuka, tanpa bullet, tanpa bold/markdown.",
    "- Baris 1: satu paragraf singkat berisi Inti dan maksud utama email terakhir sesuai konteks diskusi sebelumnya (nyatakan jelas jika hanya update/FYI).",
    "- Baris 2: tulis 'Aksi: <tindakan konkret & PIC yang harus bertindak>' (hapus baris ini jika tidak ada tindakan yang diminta).",
    "- Baris 3: tulis 'Tenggat: <jadwal/batas waktu eksplisit>' (hapus baris ini jika tidak ada tenggat tertulis).",
    "- Hanya gunakan fakta eksplisit dari thread; jangan mengarang tenggat, PIC, atau keputusan.",
    hasTokens
      ? "- Pertahankan persis token samaran yang sudah ada di teks, dan jangan pernah membuat placeholder baru sendiri."
      : "- Tulis semua nama orang, perusahaan, dan lokasi apa adanya tanpa menyamarkan.",
    "Contoh output ideal:",
    "Rapat koordinasi proyek dijadwalkan ulang ke Kamis karena ruangan belum tersedia, tanpa perubahan agenda.",
    "Aksi: Budi mengonfirmasi kehadiran peserta sebelum rapat.",
    "Tenggat: Kamis pukul 10.00.",
    "",
    mask.maskedText,
  ].join("\n");
  return { prompt, mask };
}
