import { describe, expect, it } from "vitest";
import { featuresOfType, priceUnit } from "./listingFeatures";
import { LISTING_TYPES } from "./labels";

describe("featuresOfType", () => {
  it("asks for no room count on a single room", () => {
    expect(featuresOfType("room")).toEqual({
      hasRoomCounts: false,
      amenities: ["furnished", "modern", "kitchenette", "fence"],
    });
  });

  it("asks for the room counts, fence, parking and furniture on every other type", () => {
    for (const type of LISTING_TYPES.filter((value) => value !== "room")) {
      expect(featuresOfType(type)).toEqual({
        hasRoomCounts: true,
        amenities: ["furnished", "fence", "parking"],
      });
    }
  });
});

describe("priceUnit", () => {
  it("bills a furnished property by the night", () => {
    expect(priceUnit(["fence", "furnished"])).toBe("night");
  });

  it("bills any other property by the month", () => {
    expect(priceUnit(["fence", "parking"])).toBe("month");
    expect(priceUnit([])).toBe("month");
  });
});
