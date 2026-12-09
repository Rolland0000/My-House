export const SUPPORTED_LANGUAGES = ["en", "fr"] as const;

export type AppLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const DEFAULT_LANGUAGE: AppLanguage = "fr";

export const LANGUAGE_STORAGE_KEY = "myhouse.language";

/** BCP 47 locale passed to `Intl`; English uses day-month order, as in the target markets. */
export const INTL_LOCALE: Record<AppLanguage, string> = {
  en: "en-GB",
  fr: "fr-FR",
};

export function toAppLanguage(language: string | undefined): AppLanguage {
  return SUPPORTED_LANGUAGES.find((supported) => supported === language) ?? DEFAULT_LANGUAGE;
}

/** Reduces `en-US` / `fr-CM` to the bare language, which is all the app distinguishes. */
export function toBaseLanguage(languageTag: string): string {
  return languageTag.split("-")[0].toLowerCase();
}
