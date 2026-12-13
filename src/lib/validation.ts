import type { LocalDate } from "../types/domain";

export interface LocalEventInput {
  title: string;
  date: LocalDate;
  startTime: string;
  endTime: string;
  isAllDay: boolean;
  location?: string;
  meetingUrl?: string;
}

export type ValidateEventInputResult =
  | { ok: true }
  | { ok: false; errors: Partial<Record<keyof LocalEventInput, string>> };

export function validateEventInput(i: LocalEventInput): ValidateEventInputResult {
  const errors: Partial<Record<keyof LocalEventInput, string>> = {};

  const title = i.title.trim();
  if (title.length < 1 || title.length > 300) {
    errors.title = "Judul wajib diisi (1-300 karakter).";
  }

  if (!i.isAllDay && !(i.endTime > i.startTime)) {
    errors.endTime = "Jam selesai harus setelah jam mulai.";
  }

  const meetingUrl = i.meetingUrl?.trim() ?? "";
  if (meetingUrl !== "") {
    let validUrl = false;
    try {
      const parsed = new URL(meetingUrl);
      validUrl = parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      validUrl = false;
    }
    if (!validUrl) {
      errors.meetingUrl = "Link rapat harus berupa URL http:// atau https:// yang valid.";
    }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true };
}
