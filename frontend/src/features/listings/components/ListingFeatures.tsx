import { useId, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  BedDouble,
  CookingPot,
  DoorOpen,
  Ruler,
  ShowerHead,
  Sofa,
  SquareCheck,
  type LucideIcon,
} from "lucide-react";
import type { ListingDetail } from "../api";
import { useListingLabels } from "../labels";

function FeatureItem({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <li className="flex items-center gap-3 text-base text-text">
      <span className="flex size-9 flex-none items-center justify-center rounded-sm bg-primary-soft text-ink-600">
        <Icon className="size-4.5" strokeWidth={1.8} aria-hidden="true" />
      </span>
      {children}
    </li>
  );
}

/** Surface, rooms and ticked features in columns. Renders nothing when the owner gave none. */
function ListingFeatures({ listing }: { listing: ListingDetail }) {
  const { t } = useTranslation("listings");
  const labels = useListingLabels();
  const headingId = useId();

  const counts = [
    { field: "bedrooms", count: listing.bedrooms, icon: BedDouble },
    { field: "livingRooms", count: listing.living_rooms, icon: Sofa },
    { field: "showers", count: listing.showers, icon: ShowerHead },
    { field: "kitchens", count: listing.kitchens, icon: CookingPot },
  ] as const;
  const shownCounts = counts.filter(({ count }) => Boolean(count));
  // The overall room count says nothing more once the rooms are detailed.
  const rooms = shownCounts.length === 0 ? listing.rooms : null;

  if (!listing.surface_m2 && !rooms && shownCounts.length === 0 && listing.amenities.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="mb-4 text-[17px] font-bold text-ink-900">
        {t("detail.features")}
      </h2>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-3.5 sm:grid-cols-3">
        {listing.surface_m2 ? (
          <FeatureItem icon={Ruler}>
            {t("detail.surface", { surface: listing.surface_m2 })}
          </FeatureItem>
        ) : null}
        {rooms ? (
          <FeatureItem icon={DoorOpen}>{t("detail.rooms", { count: rooms })}</FeatureItem>
        ) : null}
        {shownCounts.map(({ field, count, icon }) => (
          <FeatureItem key={field} icon={icon}>
            {labels.roomCount(field, count ?? 0)}
          </FeatureItem>
        ))}
        {listing.amenities.map((amenity) => (
          <FeatureItem key={amenity} icon={SquareCheck}>
            {labels.amenity(amenity)}
          </FeatureItem>
        ))}
      </ul>
    </section>
  );
}

export { ListingFeatures };
