import { ApiError } from "../../shared/api/client";
import type { ListingDetail, ListingRequest, ListingType } from "./api";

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
export const ROOMS_MIN = 0;
export const ROOMS_MAX = 100;

export interface ListingFormValues {
  title: string;
  description: string;
  type: ListingType | "";
  price: number;
  surfaceM2: number;
  rooms: number;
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
  "city",
  "neighborhood",
]);

// The only server field name (`shared/errors.rs` `FieldError.field`) that
// isn't already a valid `ListingFormValues` key as-is.
const SERVER_FIELD_OVERRIDES: Partial<Record<string, keyof ListingFormValues>> = {
  surface_m2: "surfaceM2",
};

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
  rooms: { min: ROOMS_MIN, max: ROOMS_MAX },
  city: { max: PLACE_NAME_MAX_LENGTH },
  neighborhood: { max: PLACE_NAME_MAX_LENGTH },
};

export const requiredFieldRule = { required: REQUIRED };

/** Shared by the three optional-or-required integer fields (price, surface,
 *  rooms): accepts an empty (`NaN`) value, rejects a non-integer one. */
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

/** Built only from values that already passed the form's own validation —
 *  `price`, `type`, `city` and `neighborhood` are never empty here. An
 *  optional numeric field left blank reads as `NaN` (react-hook-form's
 *  `valueAsNumber`) and is omitted rather than sent as `NaN`. */
export function toListingPayload(values: ListingFormValues): ListingRequest {
  const payload: ListingRequest = {
    title: values.title.trim(),
    description: values.description.trim(),
    type: values.type as ListingType,
    price: values.price,
    city: normalizePlaceName(values.city),
    neighborhood: normalizePlaceName(values.neighborhood),
  };
  if (Number.isFinite(values.surfaceM2)) payload.surface_m2 = values.surfaceM2;
  if (Number.isFinite(values.rooms)) payload.rooms = values.rooms;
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
