import { describe, expect, it } from "vitest";
import { OWNER_REQUEST_STATUS_TONE } from "./ownerRequestStatusBadge";

describe("OWNER_REQUEST_STATUS_TONE", () => {
  it("maps each status to its tone", () => {
    expect(OWNER_REQUEST_STATUS_TONE).toEqual({
      pending: "warning",
      approved: "success",
      rejected: "error",
    });
  });
});
