import i18next, { type i18n, type Module } from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { resources, NAMESPACES } from "./resources";
import {
  DEFAULT_LANGUAGE,
  LANGUAGE_STORAGE_KEY,
  SUPPORTED_LANGUAGES,
  toBaseLanguage,
  type AppLanguage,
} from "./language";

const STORED_CHOICE_CACHE = ["localStorage"];

export interface AppI18n {
  instance: i18n;
  /** Saves the choice in this browser only, then switches without a reload. */
  changeLanguage: (language: AppLanguage) => Promise<unknown>;
}

/** Both languages are bundled and init runs synchronously, so the first render already has its language. */
export function createI18n(plugins: Module[] = []): AppI18n {
  const detector = new LanguageDetector();
  const instance = i18next.createInstance();
  instance.use(detector);
  for (const plugin of plugins) instance.use(plugin);

  void instance.init({
    resources,
    ns: NAMESPACES,
    defaultNS: "common",
    supportedLngs: [...SUPPORTED_LANGUAGES],
    fallbackLng: DEFAULT_LANGUAGE,
    initAsync: false,
    // React already escapes rendered text.
    interpolation: { escapeValue: false },
    detection: {
      order: ["localStorage", "navigator"],
      lookupLocalStorage: LANGUAGE_STORAGE_KEY,
      // i18next caches every resolved language, including the detected one;
      // only an explicit choice may be stored, so a browser language keeps applying until then.
      caches: [],
      convertDetectedLanguage: toBaseLanguage,
    },
  });

  return {
    instance,
    async changeLanguage(language) {
      await instance.changeLanguage(language);
      detector.cacheUserLanguage(language, STORED_CHOICE_CACHE);
    },
  };
}
