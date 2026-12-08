import { INTL_LOCALE, type AppLanguage } from "../i18n/language";

export const PRICE_CURRENCY = "XAF";

const BYTES_PER_MB = 1024 * 1024;

const priceFormatters = new Map<AppLanguage, Intl.NumberFormat>();
const megabyteFormatters = new Map<AppLanguage, Intl.NumberFormat>();
const dateFormatters = new Map<AppLanguage, Intl.DateTimeFormat>();

function cachedFormatter<T>(cache: Map<AppLanguage, T>, language: AppLanguage, create: () => T): T {
  let formatter = cache.get(language);
  if (!formatter) {
    formatter = create();
    cache.set(language, formatter);
  }
  return formatter;
}

/** Amount only, grouped per the language ("150 000" in French, "150,000" in English); the currency stays XAF. */
export function formatPrice(price: number, language: AppLanguage): string {
  return cachedFormatter(
    priceFormatters,
    language,
    () => new Intl.NumberFormat(INTL_LOCALE[language])
  ).format(price);
}

/** A file size in megabytes with one decimal, e.g. "1,2" / "1.2"; the caller adds the unit. */
export function formatMegabytes(bytes: number, language: AppLanguage): string {
  return cachedFormatter(
    megabyteFormatters,
    language,
    () =>
      new Intl.NumberFormat(INTL_LOCALE[language], {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      })
  ).format(bytes / BYTES_PER_MB);
}

/** Whole megabytes, for size limits written in copy (5 MB, 3 MB). */
export function toWholeMegabytes(bytes: number): number {
  return Math.round(bytes / BYTES_PER_MB);
}

/** A calendar date from an ISO timestamp, e.g. "8 déc. 2026" / "8 Dec 2026". */
export function formatDate(isoTimestamp: string, language: AppLanguage): string {
  return cachedFormatter(
    dateFormatters,
    language,
    () => new Intl.DateTimeFormat(INTL_LOCALE[language], { dateStyle: "medium" })
  ).format(new Date(isoTimestamp));
}

export function formatCountdown(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

/** First and last name joined by a space, skipping blank parts; "" when both are blank. */
export function formatFullName(firstName?: string | null, lastName?: string | null): string {
  return [firstName, lastName]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ");
}

/** Initials for the ink-900 avatar square used throughout the header/profile/detail. */
export function formatInitials(firstName?: string | null, lastName?: string | null): string {
  return [firstName, lastName]
    .map((part) => part?.trim()?.[0])
    .filter(Boolean)
    .join("")
    .toUpperCase();
}
