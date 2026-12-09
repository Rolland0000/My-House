import { describe, expect, it } from "vitest";
import { NAMESPACES, resources } from "./resources";

type Tree = { readonly [key: string]: string | Tree };

function flattenKeys(tree: Tree, prefix = ""): string[] {
  return Object.entries(tree).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof value === "string" ? [path] : flattenKeys(value, path);
  });
}

function emptyValues(tree: Tree, prefix = ""): string[] {
  return Object.entries(tree).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value !== "string") return emptyValues(value, path);
    return value.trim() ? [] : [path];
  });
}

function valuesByKey(tree: Tree, prefix = ""): Map<string, string> {
  const entries = Object.entries(tree).flatMap(([key, value]): [string, string][] => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof value === "string" ? [[path, value]] : [...valuesByKey(value, path)];
  });
  return new Map(entries);
}

/** `{{name}}` placeholders and `<tag>` names, which code supplies whatever the language. */
function placeholders(text: string): string[] {
  const variables = [...text.matchAll(/\{\{\s*([\w.]+)/g)].map((match) => `{{${match[1]}}}`);
  const tags = [...text.matchAll(/<(\w+)>/g)].map((match) => `<${match[1]}>`);
  return [...variables, ...tags].sort();
}

describe("translation resources", () => {
  it.each(NAMESPACES)("has the same keys in English and French in %s", (namespace) => {
    const englishKeys = flattenKeys(resources.en[namespace] as Tree).sort();
    const frenchKeys = flattenKeys(resources.fr[namespace] as Tree).sort();
    expect(frenchKeys).toEqual(englishKeys);
  });

  it.each(NAMESPACES)("has no empty translation in %s", (namespace) => {
    expect(emptyValues(resources.en[namespace] as Tree)).toEqual([]);
    expect(emptyValues(resources.fr[namespace] as Tree)).toEqual([]);
  });

  it.each(NAMESPACES)("uses the same placeholders in both languages in %s", (namespace) => {
    const english = valuesByKey(resources.en[namespace] as Tree);
    const french = valuesByKey(resources.fr[namespace] as Tree);
    const mismatches = [...english].filter(
      ([key, text]) => placeholders(text).join() !== placeholders(french.get(key) ?? text).join()
    );
    expect(mismatches.map(([key]) => key)).toEqual([]);
  });

  it("bundles the same namespaces for both languages", () => {
    expect(Object.keys(resources.fr).sort()).toEqual(Object.keys(resources.en).sort());
  });
});
