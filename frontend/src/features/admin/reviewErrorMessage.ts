import { ApiError } from "../../shared/api/client";

/** Another admin decided first; every other error gets the shared per-code message. */
export function isAlreadyReviewed(error: unknown): boolean {
  return error instanceof ApiError && error.code === "OWNER_REQUEST_ALREADY_REVIEWED";
}
