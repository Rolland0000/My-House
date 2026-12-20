import type { ListingAmenity, ListingType } from "./api";

/** Room counts of the form, in display order. */
export const ROOM_COUNT_FIELDS = ["bedrooms", "livingRooms", "showers", "kitchens"] as const;
export type RoomCountField = (typeof ROOM_COUNT_FIELDS)[number];

interface TypeFeatures {
  hasRoomCounts: boolean;
  amenities: readonly ListingAmenity[];
}

const HOME_FEATURES: TypeFeatures = {
  hasRoomCounts: true,
  amenities: ["furnished", "fence", "parking"],
};

const SINGLE_ROOM_FEATURES: TypeFeatures = {
  hasRoomCounts: false,
  amenities: ["furnished", "modern", "kitchenette", "fence"],
};

/** What the form asks for a property type: a single room has no rooms to count. */
export function featuresOfType(type: ListingType): TypeFeatures {
  return type === "room" ? SINGLE_ROOM_FEATURES : HOME_FEATURES;
}

export type PriceUnit = "night" | "month";

/** A furnished property is rented by the night, any other by the month. */
export function priceUnit(amenities: readonly ListingAmenity[]): PriceUnit {
  return amenities.includes("furnished") ? "night" : "month";
}
