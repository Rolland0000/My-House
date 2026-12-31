import { describe, expect, it } from "vitest";
import { isCameroonPhone, isOptionalCameroonPhone, normalizePhone } from "./phone";

describe("isCameroonPhone", () => {
  it.each(["+237699999999", "+237233000000", "+237 6 99 99 99 99"])("accepts %s", (value) => {
    expect(isCameroonPhone(value)).toBe(true);
  });

  it.each([
    "",
    "abc",
    "699999999",
    "+225699999999",
    "+237799999999",
    "+23769999999",
    "+2376999999999",
    "+23769999999a",
    "+237-699-999-999",
  ])("rejects %j", (value) => {
    expect(isCameroonPhone(value)).toBe(false);
  });
});

describe("isOptionalCameroonPhone", () => {
  it("accepts an empty value but checks a filled one", () => {
    expect(isOptionalCameroonPhone("  ")).toBe(true);
    expect(isOptionalCameroonPhone("abc")).toBe(false);
  });
});

describe("normalizePhone", () => {
  it("removes spaces", () => {
    expect(normalizePhone(" +237 699 99 99 99 ")).toBe("+237699999999");
  });
});
