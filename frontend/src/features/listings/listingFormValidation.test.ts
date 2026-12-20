import { describe, expect, it } from "vitest";
import { ApiError } from "../../shared/api/client";
import type { ListingDetail } from "./api";
import {
  integerFieldRule,
  listingDetailToFormValues,
  listingRequestProblem,
  normalizePlaceName,
  placeNameFieldRule,
  serverFieldToFormField,
  toListingPayload,
  trimmedTextFieldRule,
  type ListingFormValues,
} from "./listingFormValidation";

describe("normalizePlaceName", () => {
  it("trims leading and trailing spaces", () => {
    expect(normalizePlaceName("  Dakar ")).toBe("Dakar");
  });

  it("collapses a run of internal whitespace to a single space", () => {
    expect(normalizePlaceName("Plateau   Nord")).toBe("Plateau Nord");
  });

  it("collapses tabs, newlines, and non-breaking spaces", () => {
    expect(normalizePlaceName("Plateau\t\n Nord")).toBe("Plateau Nord");
  });

  it("returns an empty string for a value made only of whitespace", () => {
    expect(normalizePlaceName("     \t ")).toBe("");
  });
});

function baseValues(overrides: Partial<ListingFormValues> = {}): ListingFormValues {
  return {
    title: "Studio meuble Plateau",
    description: "Un bel appartement bien situe pres du centre-ville.",
    type: "studio",
    price: 150000,
    surfaceM2: 35,
    rooms: 1,
    bedrooms: 2,
    livingRooms: 1,
    showers: NaN,
    kitchens: 0,
    amenities: ["furnished", "parking"],
    city: "  Dakar ",
    neighborhood: "Plateau   Nord",
    ...overrides,
  };
}

describe("toListingPayload", () => {
  it("trims text fields and normalizes city and neighborhood", () => {
    const payload = toListingPayload(baseValues());
    expect(payload.title).toBe("Studio meuble Plateau");
    expect(payload.city).toBe("Dakar");
    expect(payload.neighborhood).toBe("Plateau Nord");
  });

  it("omits surface_m2 and rooms when left empty (NaN)", () => {
    const payload = toListingPayload(baseValues({ surfaceM2: NaN, rooms: NaN }));
    expect(payload).not.toHaveProperty("surface_m2");
    expect(payload).not.toHaveProperty("rooms");
  });

  it("includes surface_m2 and rooms when provided", () => {
    const payload = toListingPayload(baseValues());
    expect(payload.surface_m2).toBe(35);
    expect(payload.rooms).toBe(1);
  });

  it("sends the room counts that were filled in, zero included", () => {
    const payload = toListingPayload(baseValues());
    expect(payload).toMatchObject({ bedrooms: 2, living_rooms: 1, kitchens: 0 });
    expect(payload).not.toHaveProperty("showers");
    expect(payload.amenities).toEqual(["furnished", "parking"]);
  });

  it("drops what a single room doesn't have after a change of type", () => {
    const payload = toListingPayload(baseValues({ type: "room" }));
    for (const key of ["bedrooms", "living_rooms", "showers", "kitchens"]) {
      expect(payload).not.toHaveProperty(key);
    }
    expect(payload.amenities).toEqual(["furnished"]);
  });

  it("never emits an owner_id field", () => {
    const payload = toListingPayload(baseValues());
    expect(payload).not.toHaveProperty("owner_id");
  });
});

function baseDetail(overrides: Partial<ListingDetail> = {}): ListingDetail {
  return {
    id: "listing-1",
    title: "Studio meuble Plateau",
    description: "Un bel appartement bien situe pres du centre-ville.",
    type: "studio",
    price: 150000,
    surface_m2: 35,
    rooms: 1,
    bedrooms: 2,
    living_rooms: 1,
    showers: null,
    kitchens: 0,
    amenities: ["furnished", "parking"],
    city: "Dakar",
    neighborhood: "Plateau",
    status: "available",
    published_at: null,
    created_at: "2026-01-01T00:00:00Z",
    media: [],
    owner: { id: "owner-1", first_name: "Awa", last_name: "Diop" },
    ...overrides,
  };
}

describe("listingDetailToFormValues", () => {
  it("copies text fields and type as-is", () => {
    const values = listingDetailToFormValues(baseDetail());
    expect(values).toMatchObject({
      title: "Studio meuble Plateau",
      description: "Un bel appartement bien situe pres du centre-ville.",
      type: "studio",
      city: "Dakar",
      neighborhood: "Plateau",
      surfaceM2: 35,
      rooms: 1,
      bedrooms: 2,
      livingRooms: 1,
      showers: NaN,
      kitchens: 0,
      amenities: ["furnished", "parking"],
    });
  });

  it("keeps a whole price and rounds a float price to a whole number", () => {
    expect(listingDetailToFormValues(baseDetail()).price).toBe(150000);
    expect(listingDetailToFormValues(baseDetail({ price: 150000.0000001 })).price).toBe(150000);
  });

  it("maps null surface and rooms to NaN", () => {
    const values = listingDetailToFormValues(baseDetail({ surface_m2: null, rooms: null }));
    expect(values.surfaceM2).toBeNaN();
    expect(values.rooms).toBeNaN();
  });

  it("maps a null neighborhood to an empty string", () => {
    expect(listingDetailToFormValues(baseDetail({ neighborhood: null })).neighborhood).toBe("");
  });
});

describe("integerFieldRule", () => {
  const rule = integerFieldRule(1, 100);

  it("accepts an empty (NaN) value", () => {
    expect(rule.validate(NaN)).toBe(true);
  });

  it("accepts an integer", () => {
    expect(rule.validate(35)).toBe(true);
  });

  it("rejects a non-integer value", () => {
    expect(rule.validate(35.5)).toBe("wholeNumber");
  });

  it("carries the bounds and their error codes", () => {
    expect(rule.min).toEqual({ value: 1, message: "belowMin" });
    expect(rule.max).toEqual({ value: 100, message: "aboveMax" });
  });
});

describe("trimmedTextFieldRule", () => {
  const rule = trimmedTextFieldRule(5, 10);

  it("requires a value", () => {
    expect(rule.required).toBe("required");
  });

  it("rejects a value made only of whitespace", () => {
    expect(rule.validate("     ")).toBe("required");
  });

  it("checks both bounds on the trimmed length", () => {
    expect(rule.validate("  abcd  ")).toBe("tooShort");
    expect(rule.validate("  abcde  ")).toBe(true);
    expect(rule.validate("a".repeat(10))).toBe(true);
    expect(rule.validate("a".repeat(11))).toBe("tooLong");
  });

  it("counts characters, not UTF-16 units", () => {
    expect(rule.validate("😀".repeat(5))).toBe(true);
    expect(rule.validate("😀".repeat(10))).toBe(true);
  });
});

describe("placeNameFieldRule", () => {
  const rule = placeNameFieldRule();

  it("requires a value", () => {
    expect(rule.required).toBe("required");
  });

  it("rejects a value made only of whitespace", () => {
    expect(rule.validate("   ")).toBe("required");
  });

  it("bounds the length", () => {
    expect(rule.maxLength.message).toBe("tooLong");
  });

  it("accepts a normal value", () => {
    expect(rule.validate("Dakar")).toBe(true);
  });
});

describe("serverFieldToFormField", () => {
  it("maps a field that matches the form's own name as-is", () => {
    expect(serverFieldToFormField("title")).toBe("title");
  });

  it("maps the snake_case fields that differ from their form name", () => {
    expect(serverFieldToFormField("surface_m2")).toBe("surfaceM2");
    expect(serverFieldToFormField("living_rooms")).toBe("livingRooms");
  });

  it("returns undefined for a field the form doesn't have", () => {
    expect(serverFieldToFormField("owner_id")).toBeUndefined();
  });
});

describe("listingRequestProblem", () => {
  it("maps VALIDATION_FAILED to the field-fix banner", () => {
    expect(listingRequestProblem(new ApiError(422, "VALIDATION_FAILED", "Invalid"))).toBe(
      "validationFailed"
    );
  });

  it("maps FORBIDDEN to the role-not-active banner", () => {
    expect(listingRequestProblem(new ApiError(403, "FORBIDDEN", "Forbidden"))).toBe(
      "roleNotActive"
    );
  });

  it("leaves other codes and non-API errors to the shared messages", () => {
    expect(listingRequestProblem(new ApiError(500, "INTERNAL_ERROR", "Boom"))).toBeNull();
    expect(listingRequestProblem(new Error("network down"))).toBeNull();
  });
});
