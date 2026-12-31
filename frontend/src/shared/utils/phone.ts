const CAMEROON_PHONE = /^\+237[26]\d{8}$/;

export const PHONE_PLACEHOLDER = "+237 6XX XX XX XX";

export function normalizePhone(value: string): string {
  return value.replace(/\s/g, "");
}

export function isCameroonPhone(value: string): boolean {
  return CAMEROON_PHONE.test(normalizePhone(value));
}

export function isOptionalCameroonPhone(value: string): boolean {
  return !normalizePhone(value) || isCameroonPhone(value);
}
