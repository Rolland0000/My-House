import { ApiError } from "../api/client";
import enCommon from "./locales/en/common.json";
import { i18n } from "./index";

type ErrorCode = Exclude<keyof typeof enCommon.errors, "generic">;

function isKnownErrorCode(code: string): code is ErrorCode {
  return code !== "generic" && Object.hasOwn(enCommon.errors, code);
}

/** The message for a backend error code in the active language; a generic one for an unknown code or a non-API error. */
export function apiErrorMessage(error: unknown): string {
  if (error instanceof ApiError && isKnownErrorCode(error.code)) {
    return i18n.t(`errors.${error.code}`);
  }
  return i18n.t("errors.generic");
}
