import { afterEach, describe, expect, it, vi } from "vitest";
import { createI18n } from "./createI18n";
import { LANGUAGE_STORAGE_KEY } from "./language";

function stubBrowser({ stored, languages }: { stored?: string; languages: string[] }) {
  const storage = new Map<string, string>(stored ? [[LANGUAGE_STORAGE_KEY, stored]] : []);
  const localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => void storage.set(key, value),
    removeItem: (key: string) => void storage.delete(key),
  };
  vi.stubGlobal("window", { localStorage });
  vi.stubGlobal("navigator", { languages, language: languages[0] });
  return storage;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("initial language", () => {
  it("uses the stored choice before the browser language", () => {
    stubBrowser({ stored: "en", languages: ["fr-FR"] });
    expect(createI18n().instance.language).toBe("en");
  });

  it("uses the browser language when nothing is stored", () => {
    stubBrowser({ languages: ["en-US", "fr"] });
    expect(createI18n().instance.language).toBe("en");
  });

  it("takes the first supported browser language", () => {
    stubBrowser({ languages: ["de-DE", "fr-CM", "en"] });
    expect(createI18n().instance.language).toBe("fr");
  });

  it("falls back to French when no browser language is supported", () => {
    stubBrowser({ languages: ["de-DE", "es"] });
    expect(createI18n().instance.language).toBe("fr");
  });

  it("ignores an unsupported stored value", () => {
    stubBrowser({ stored: "de", languages: ["en-GB"] });
    expect(createI18n().instance.language).toBe("en");
  });

  it("does not store the detected language", () => {
    const storage = stubBrowser({ languages: ["en-US"] });
    createI18n();
    expect(storage.has(LANGUAGE_STORAGE_KEY)).toBe(false);
  });
});

describe("changeLanguage", () => {
  it("switches and stores the choice for later visits", async () => {
    const storage = stubBrowser({ languages: ["fr"] });
    const appI18n = createI18n();

    await appI18n.changeLanguage("en");

    expect(appI18n.instance.language).toBe("en");
    expect(storage.get(LANGUAGE_STORAGE_KEY)).toBe("en");
    stubBrowser({ stored: storage.get(LANGUAGE_STORAGE_KEY), languages: ["fr"] });
    expect(createI18n().instance.language).toBe("en");
  });
});
