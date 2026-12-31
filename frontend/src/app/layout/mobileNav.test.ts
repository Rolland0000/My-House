import { describe, expect, it } from "vitest";
import { activeMobileTab, backFallbackPath, isMainSection } from "./mobileNav";

const PUBLISH = "/owner/listings/new";

describe("activeMobileTab", () => {
  it("marks Home on the home page only", () => {
    expect(activeMobileTab("/", PUBLISH)).toBe("home");
    expect(activeMobileTab("/about", PUBLISH)).toBeNull();
  });

  it("marks Search on both listing screens", () => {
    expect(activeMobileTab("/search", PUBLISH)).toBe("search");
    expect(activeMobileTab("/listings", PUBLISH)).toBe("search");
  });

  it("marks Publish on its target rather than My properties", () => {
    expect(activeMobileTab(PUBLISH, PUBLISH)).toBe("publish");
    expect(activeMobileTab("/owner-request", "/owner-request")).toBe("publish");
  });

  it("marks My properties on the owner pages", () => {
    expect(activeMobileTab("/owner/listings", PUBLISH)).toBe("owner");
    expect(activeMobileTab("/owner/listings/42/edit", PUBLISH)).toBe("owner");
  });

  it("marks Account on the profile", () => {
    expect(activeMobileTab("/profile", PUBLISH)).toBe("account");
  });
});

describe("isMainSection", () => {
  it("leaves out pages opened from a section", () => {
    expect(isMainSection("/owner/listings")).toBe(true);
    expect(isMainSection("/listings/42")).toBe(false);
  });
});

describe("backFallbackPath", () => {
  it("returns an owner sub-page to My properties and everything else home", () => {
    expect(backFallbackPath("/owner/listings/42/photos")).toBe("/owner/listings");
    expect(backFallbackPath("/listings/42")).toBe("/");
  });
});
