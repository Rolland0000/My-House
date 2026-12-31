import {
  ADD_PROPERTY_PATH,
  OWNER_REQUEST_PATH,
  OWNER_REQUEST_STATUS_PATH,
} from "../../shared/utils/siteLinks";

/** Where "Publish" leads: the new listing form, the pending request, or the owner request. */
export function publishPath(isOwner: boolean, isRequestPending: boolean): string {
  if (isOwner) return ADD_PROPERTY_PATH;
  return isRequestPending ? OWNER_REQUEST_STATUS_PATH : OWNER_REQUEST_PATH;
}
