import { MAX_NAME_LENGTH, MAX_PHONE_LENGTH } from "../../shared/api/constants";
import { isCameroonPhone } from "../../shared/utils/phone";

type ProfileField = "firstName" | "lastName" | "phone";

/** Translated under `common:validation`. */
export type ProfileFieldError = "required" | "tooLong" | "invalidPhone";

export type ProfileFieldErrors = Partial<Record<ProfileField, ProfileFieldError>>;

const FIELDS_BY_SERVER_NAME: [string, ProfileField][] = [
  ["first_name", "firstName"],
  ["last_name", "lastName"],
  ["phone", "phone"],
];

export function maxLengthOf(field: ProfileField): number {
  return field === "phone" ? MAX_PHONE_LENGTH : MAX_NAME_LENGTH;
}

/** Maps a server 400 back onto the field it names, restated in the form's own
 *  wording — the raw server message shouldn't reach the UI. An unrecognised
 *  rule returns null so it surfaces in the banner rather than as a
 *  mislabelled field error. */
export function serverFieldError(
  message: string
): { field: ProfileField; error: ProfileFieldError } | null {
  const match = FIELDS_BY_SERVER_NAME.find(([name]) => message.includes(name));
  if (!match) return null;
  const [, field] = match;

  if (message.includes("at most")) return { field, error: "tooLong" };
  if (message.includes("required") || message.includes("missing field")) {
    return { field, error: "required" };
  }
  return null;
}

export function validate(firstName: string, lastName: string, phone: string): ProfileFieldErrors {
  const errors: ProfileFieldErrors = {};
  if (firstName.trim().length > MAX_NAME_LENGTH) errors.firstName = "tooLong";
  if (!lastName.trim()) errors.lastName = "required";
  else if (lastName.trim().length > MAX_NAME_LENGTH) errors.lastName = "tooLong";
  if (!phone.trim()) errors.phone = "required";
  else if (!isCameroonPhone(phone)) errors.phone = "invalidPhone";
  return errors;
}
