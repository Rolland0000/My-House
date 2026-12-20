import { useTranslation } from "react-i18next";
import type { BadgeTone } from "../../shared/components";
import type { ListingAmenity, ListingStatus, ListingType } from "./api";
import type { RoomCountField } from "./listingFeatures";
import type { ListingVisibility } from "./listingVisibility";

/** In display order; each value has its label under `listings:type`. */
export const LISTING_TYPES: readonly ListingType[] = [
  "apartment",
  "studio",
  "house",
  "room",
  "villa",
  "other",
];

export const VISIBILITY_BADGE_TONE: Record<ListingVisibility, BadgeTone> = {
  draft: "warning",
  published: "success",
  hidden: "error",
};

export const AVAILABILITY_BADGE_TONE: Record<ListingStatus, BadgeTone> = {
  available: "success",
  unavailable: "error",
};

export const LISTING_STATUSES = Object.keys(AVAILABILITY_BADGE_TONE) as ListingStatus[];

/** Labels of the listing enums in the active language. */
export function useListingLabels() {
  const { t } = useTranslation("listings");
  return {
    type: (type: ListingType) => t(`type.${type}`),
    availability: (status: ListingStatus) => t(`availability.${status}`),
    amenity: (amenity: ListingAmenity) => t(`amenity.${amenity}`),
    roomCount: (field: RoomCountField, count: number) => t(`roomCount.${field}`, { count }),
    visibility: (visibility: ListingVisibility) => t(`visibility.${visibility}`),
  };
}
