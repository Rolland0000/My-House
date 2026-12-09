import { initReactI18next } from "react-i18next";
import { createI18n } from "./createI18n";
import { INTL_LOCALE, toAppLanguage, type AppLanguage } from "./language";

const appI18n = createI18n([initReactI18next]);

export const i18n = appI18n.instance;
export const changeAppLanguage = appI18n.changeLanguage;

function syncDocumentLanguage(language: string) {
  // Absent under the unit-test runner, which imports modules that read translations.
  if (typeof document === "undefined") return;
  document.documentElement.lang = toAppLanguage(language);
}

syncDocumentLanguage(i18n.language);
i18n.on("languageChanged", syncDocumentLanguage);

export function currentLanguage(): AppLanguage {
  return toAppLanguage(i18n.language);
}

export { INTL_LOCALE, toAppLanguage };
export type { AppLanguage };
