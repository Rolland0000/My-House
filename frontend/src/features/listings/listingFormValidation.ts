import { ApiError } from "../../shared/api/client";
import type { ListingAmenity, ListingDetail, ListingRequest, ListingType } from "./api";
import { featuresOfType, ROOM_COUNT_FIELDS, type RoomCountField } from "./listingFeatures";

// Bounds mirroring `backend/src/modules/listings/service.rs` — the server
// stays the authority; these only spare the user a round-trip.
export const TITLE_MIN_LENGTH = 5;
export const TITLE_MAX_LENGTH = 120;
export const DESCRIPTION_MIN_LENGTH = 20;
export const DESCRIPTION_MAX_LENGTH = 2000;
export const PRICE_MIN = 1;
export const PRICE_MAX = 9_999_999_999;
export const PLACE_NAME_MAX_LENGTH = 100;
export const SURFACE_M2_MIN = 1;
export const SURFACE_M2_MAX = 100_000;
export const ROOM_COUNT_MIN = 0;
export const ROOM_COUNT_MAX = 50;

export interface ListingFormValues {
  title: string;
  description: string;
  type: ListingType | "";
  price: number;
  surfaceM2: number;
  /** Overall count of an older listing. The form has no input for it and sends it back as is. */
  rooms: number;
  bedrooms: number;
  livingRooms: number;
  showers: number;
  kitchens: number;
  amenities: ListingAmenity[];
  city: string;
  neighborhood: string;
}

const FORM_FIELD_NAMES = new Set<keyof ListingFormValues>([
  "title",
  "description",
  "type",
  "price",
  "surfaceM2",
  "rooms",
  ...ROOM_COUNT_FIELDS,
  "amenities",
  "city",
  "neighborhood",
]);

// Server field names that differ from their `ListingFormValues` key.
const SERVER_FIELD_OVERRIDES: Partial<Record<string, keyof ListingFormValues>> = {
  surface_m2: "surfaceM2",
  living_rooms: "livingRooms",
};

const ROOM_COUNT_PAYLOAD_KEYS = {
  bedrooms: "bedrooms",
  livingRooms: "living_rooms",
  showers: "showers",
  kitchens: "kitchens",
} as const satisfies Record<RoomCountField, keyof ListingRequest>;

const ROOM_COUNT_LIMITS = { min: ROOM_COUNT_MIN, max: ROOM_COUNT_MAX };

/** Maps a 422's server field name back onto this form's field name, for
 *  `setError`. A name the form doesn't have returns `undefined` so it only
 *  shows up in the summary banner. */
export function serverFieldToFormField(field: string): keyof ListingFormValues | undefined {
  const override = SERVER_FIELD_OVERRIDES[field];
  if (override) return override;
  return FORM_FIELD_NAMES.has(field as keyof ListingFormValues)
    ? (field as keyof ListingFormValues)
    : undefined;
}

/** The rules below put one of these codes in the field's error message; the form
 *  translates it under `listings:form.errors`, with the field's own bounds, so an
 *  error already on screen follows a language change. `server` marks a 422 field. */
export type ListingFieldErrorCode =
  "required" | "tooShort" | "tooLong" | "wholeNumber" | "belowMin" | "aboveMax" | "server";

const REQUIRED: ListingFieldErrorCode = "required";

/** Bounds each field's error messages name. */
export const FIELD_LIMITS: Record<keyof ListingFormValues, { min?: number; max?: number }> = {
  title: { min: TITLE_MIN_LENGTH, max: TITLE_MAX_LENGTH },
  description: { min: DESCRIPTION_MIN_LENGTH, max: DESCRIPTION_MAX_LENGTH },
  type: {},
  price: { min: PRICE_MIN, max: PRICE_MAX },
  surfaceM2: { min: SURFACE_M2_MIN, max: SURFACE_M2_MAX },
  rooms: {},
  bedrooms: ROOM_COUNT_LIMITS,
  livingRooms: ROOM_COUNT_LIMITS,
  showers: ROOM_COUNT_LIMITS,
  kitchens: ROOM_COUNT_LIMITS,
  amenities: {},
  city: { max: PLACE_NAME_MAX_LENGTH },
  neighborhood: { max: PLACE_NAME_MAX_LENGTH },
};

export const requiredFieldRule = { required: REQUIRED };

/** Shared by every integer field, optional or required: accepts an empty (`NaN`) value, rejects a non-integer one. */
export function integerFieldRule(min: number, max: number) {
  return {
    valueAsNumber: true,
    validate: (value: number): true | ListingFieldErrorCode =>
      Number.isNaN(value) || Number.isInteger(value) || "wholeNumber",
    min: { value: min, message: "belowMin" satisfies ListingFieldErrorCode },
    max: { value: max, message: "aboveMax" satisfies ListingFieldErrorCode },
  };
}

/** Title and description: required, and bounded on the trimmed length in
 *  characters, as the backend counts it (not UTF-16 units). */
export function trimmedTextFieldRule(min: number, max: number) {
  return {
    required: REQUIRED,
    validate: (value: string): true | ListingFieldErrorCode => {
      const length = [...value.trim()].length;
      if (length === 0) return "required";
      if (length < min) return "tooShort";
      if (length > max) return "tooLong";
      return true;
    },
  };
}

/** Shared by city and neighborhood: required, bounded, and rejects a value
 *  that normalizes down to nothing (e.g. spaces only). */
export function placeNameFieldRule() {
  return {
    required: REQUIRED,
    maxLength: {
      value: PLACE_NAME_MAX_LENGTH,
      message: "tooLong" satisfies ListingFieldErrorCode,
    },
    validate: (value: string): true | ListingFieldErrorCode =>
      normalizePlaceName(value).length > 0 || "required",
  };
}

/** Same transformation as the backend's `normalize_place_name`: trim, then
 *  collapse any run of whitespace (including tabs, newlines, NBSP) to one space. */
export function normalizePlaceName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

/** Expects values that passed the form's validation. Blank numbers (`NaN`) are omitted, and so are
 *  the room counts and amenities that the selected type doesn't ask for. */
export function toListingPayload(values: ListingFormValues): ListingRequest {
  const type = values.type as ListingType;
  const { hasRoomCounts, amenities } = featuresOfType(type);
  const payload: ListingRequest = {
    title: values.title.trim(),
    description: values.description.trim(),
    type,
    price: values.price,
    city: normalizePlaceName(values.city),
    neighborhood: normalizePlaceName(values.neighborhood),
    amenities: values.amenities.filter((amenity) => amenities.includes(amenity)),
  };
  if (Number.isFinite(values.surfaceM2)) payload.surface_m2 = values.surfaceM2;
  if (Number.isFinite(values.rooms)) payload.rooms = values.rooms;
  if (hasRoomCounts) {
    for (const field of ROOM_COUNT_FIELDS) {
      if (Number.isFinite(values[field])) payload[ROOM_COUNT_PAYLOAD_KEYS[field]] = values[field];
    }
  }
  return payload;
}

/** Prefill values for the edit form. Missing optional numbers become `NaN`,
 *  the same value an empty number input reads as. */
export function listingDetailToFormValues(listing: ListingDetail): ListingFormValues {
  return {
    title: listing.title,
    description: listing.description,
    type: listing.type,
    // The API serializes price as a float; the form only accepts whole numbers.
    price: Math.round(listing.price),
    surfaceM2: listing.surface_m2 ?? NaN,
    rooms: listing.rooms ?? NaN,
    bedrooms: listing.bedrooms ?? NaN,
    livingRooms: listing.living_rooms ?? NaN,
    showers: listing.showers ?? NaN,
    kitchens: listing.kitchens ?? NaN,
    amenities: listing.amenities,
    city: listing.city,
    neighborhood: listing.neighborhood ?? "",
  };
}

/** The two codes the listing form words in its own terms (`listings:form.requestErrors`);
 *  `null` sends every other error to the shared per-code messages. */
export function listingRequestProblem(error: unknown): "validationFailed" | "roleNotActive" | null {
  if (!(error instanceof ApiError)) return null;
  if (error.code === "VALIDATION_FAILED") return "validationFailed";
  if (error.code === "FORBIDDEN") return "roleNotActive";
  return null;
}
