import type { LocalDate } from "../types/domain";
import { parseLocalDate } from "./dates";

const OPTIONS: Intl.DateTimeFormatOptions = {
  day: "numeric",
  month: "long",
  year: "numeric",
};

export function hijriLabel(ld: LocalDate): string {
  const date = parseLocalDate(ld);
  const primary = new Intl.DateTimeFormat("id-ID-u-ca-islamic-umalqura", OPTIONS);
  if (primary.resolvedOptions().calendar === "islamic-umalqura") {
    return primary.format(date);
  }
  return new Intl.DateTimeFormat("id-ID-u-ca-islamic", OPTIONS).format(date);
}
