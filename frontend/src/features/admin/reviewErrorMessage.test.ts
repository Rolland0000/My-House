import { describe, expect, it } from "vitest";
import { ApiError } from "../../shared/api/client";
import { isAlreadyReviewed } from "./reviewErrorMessage";

describe("isAlreadyReviewed", () => {
  it("recognizes the 409 conflict", () => {
    expect(isAlreadyReviewed(new ApiError(409, "OWNER_REQUEST_ALREADY_REVIEWED", "conflict"))).toBe(
      true
    );
  });

  it("rejects any other error", () => {
    expect(isAlreadyReviewed(new ApiError(500, "INTERNAL_ERROR", "boom"))).toBe(false);
    expect(isAlreadyReviewed(new Error("network down"))).toBe(false);
  });
});
