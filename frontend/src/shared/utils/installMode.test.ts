import { describe, expect, it } from "vitest";
import { installMode } from "./installMode";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0";
const browser = { isStandalone: false, hasPrompt: false, maxTouchPoints: 0 };

describe("installMode", () => {
  it("offers the browser prompt once it is available", () => {
    expect(installMode({ ...browser, hasPrompt: true, userAgent: ANDROID })).toBe("prompt");
  });

  it("shows the steps on iPhone and on iPad presenting itself as a Mac", () => {
    expect(installMode({ ...browser, userAgent: IPHONE })).toBe("ios");
    expect(installMode({ ...browser, userAgent: MAC, maxTouchPoints: 5 })).toBe("ios");
  });

  it("offers nothing on a desktop Mac or a browser without a prompt", () => {
    expect(installMode({ ...browser, userAgent: MAC })).toBeNull();
    expect(installMode({ ...browser, userAgent: ANDROID })).toBeNull();
  });

  it("offers nothing in the installed app", () => {
    expect(
      installMode({ ...browser, isStandalone: true, hasPrompt: true, userAgent: ANDROID })
    ).toBeNull();
    expect(installMode({ ...browser, isStandalone: true, userAgent: IPHONE })).toBeNull();
  });
});
