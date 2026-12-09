import { describe, expect, it } from "vitest";
import { STATE_BADGE_TONE, userState } from "./adminUserBadges";

describe("userState", () => {
  it("maps is_active to the account state and its tone", () => {
    expect(userState(true)).toBe("active");
    expect(userState(false)).toBe("suspended");
    expect(STATE_BADGE_TONE[userState(true)]).toBe("success");
    expect(STATE_BADGE_TONE[userState(false)]).toBe("error");
  });
});
