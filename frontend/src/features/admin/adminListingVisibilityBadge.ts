import type { BadgeTone } from "../../shared/components";
import type { AdminListingVisibility } from "./api";

/** Labels are under `admin:visibility`. */
export const ADMIN_VISIBILITY_TONE: Record<AdminListingVisibility, BadgeTone> = {
  draft: "warning",
  no_photo: "error",
  public: "success",
  hidden: "neutral",
};
