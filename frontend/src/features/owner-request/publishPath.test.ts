import { describe, expect, it } from "vitest";
import {
  ADD_PROPERTY_PATH,
  OWNER_REQUEST_PATH,
  OWNER_REQUEST_STATUS_PATH,
} from "../../shared/utils/siteLinks";
import { publishPath } from "./publishPath";

describe("publishPath", () => {
  it("sends an owner to the new listing form", () => {
    expect(publishPath(true, false)).toBe(ADD_PROPERTY_PATH);
  });

  it("sends a seeker with a pending request to its status", () => {
    expect(publishPath(false, true)).toBe(OWNER_REQUEST_STATUS_PATH);
  });

  it("sends everyone else to the owner request", () => {
    expect(publishPath(false, false)).toBe(OWNER_REQUEST_PATH);
  });
});
