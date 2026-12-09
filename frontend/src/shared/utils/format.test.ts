import { describe, expect, it } from "vitest";
import {
  formatCountdown,
  formatDate,
  formatFullName,
  formatMegabytes,
  formatPrice,
  toWholeMegabytes,
} from "./format";

describe("formatCountdown", () => {
  it("pads minutes and seconds to two digits", () => {
    expect(formatCountdown(5)).toBe("00:05");
  });

  it("formats minutes and seconds together", () => {
    expect(formatCountdown(125)).toBe("02:05");
  });

  it("formats zero as 00:00", () => {
    expect(formatCountdown(0)).toBe("00:00");
  });
});

describe("formatPrice", () => {
  it("groups thousands per the French locale", () => {
    // Intl uses a narrow non-breaking space (U+202F) as the thousands separator.
    expect(formatPrice(1200, "fr")).toBe("1\u202f200");
  });

  it("groups thousands per the English locale", () => {
    expect(formatPrice(150000, "en")).toBe("150,000");
  });

  it("formats a value under one thousand without a separator", () => {
    expect(formatPrice(950, "fr")).toBe("950");
    expect(formatPrice(950, "en")).toBe("950");
  });
});

describe("formatDate", () => {
  const isoTimestamp = "2026-12-08T10:00:00Z";

  it("writes the date in the active language, day first", () => {
    expect(formatDate(isoTimestamp, "fr")).toBe("8 déc. 2026");
    expect(formatDate(isoTimestamp, "en")).toBe("8 Dec 2026");
  });
});

describe("formatMegabytes", () => {
  it("writes one decimal with the language's separator", () => {
    expect(formatMegabytes(1.25 * 1024 * 1024, "fr")).toBe("1,3");
    expect(formatMegabytes(1.25 * 1024 * 1024, "en")).toBe("1.3");
  });
});

describe("toWholeMegabytes", () => {
  it("converts a size limit to whole megabytes", () => {
    expect(toWholeMegabytes(5 * 1024 * 1024)).toBe(5);
  });
});

describe("formatFullName", () => {
  it("joins first and last name", () => {
    expect(formatFullName("Fatou", "Ndiaye")).toBe("Fatou Ndiaye");
  });

  it("keeps the part that is present", () => {
    expect(formatFullName("Fatou", null)).toBe("Fatou");
    expect(formatFullName(undefined, "Ndiaye")).toBe("Ndiaye");
  });

  it("trims parts and returns an empty string when both are blank", () => {
    expect(formatFullName("  Fatou ", " ")).toBe("Fatou");
    expect(formatFullName(" ", null)).toBe("");
  });
});
