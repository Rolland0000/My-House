import { describe, expect, it } from "vitest";
import { ADMIN_VISIBILITY_TONE } from "./adminListingVisibilityBadge";

describe("ADMIN_VISIBILITY_TONE", () => {
  it("maps each visibility to its tone", () => {
    expect(ADMIN_VISIBILITY_TONE).toEqual({
      draft: "warning",
      no_photo: "error",
      public: "success",
      hidden: "neutral",
    });
  });
});
