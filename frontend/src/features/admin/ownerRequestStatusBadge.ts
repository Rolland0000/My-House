import type { BadgeTone } from "../../shared/components";
import type { components } from "../../shared/api/types";

type OwnerRequestStatus = components["schemas"]["OwnerRequestStatus"];

/** Labels are under `admin:requestStatus`. */
export const OWNER_REQUEST_STATUS_TONE: Record<OwnerRequestStatus, BadgeTone> = {
  pending: "warning",
  approved: "success",
  rejected: "error",
};

export const OWNER_REQUEST_STATUSES = Object.keys(
  OWNER_REQUEST_STATUS_TONE
) as OwnerRequestStatus[];
