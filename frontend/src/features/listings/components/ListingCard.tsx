import { Link } from "react-router";
import { ImageOff, MapPin } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card } from "../../../shared/components";
import { cn } from "../../../shared/utils/cn";
import { isRemoteMediaUrl } from "../../../shared/utils/mediaUrl";
import { useListingLabels } from "../labels";
import type { ListingSummary } from "../api";
import { ListingPrice } from "./ListingPrice";

interface ListingCardProps {
  listing: ListingSummary;
}

function ListingCard({ listing }: ListingCardProps) {
  const { t } = useTranslation("listings");
  const labels = useListingLabels();
  const location = [listing.city, listing.neighborhood].filter(Boolean).join(" · ");
  const features = [
    listing.surface_m2 ? t("detail.surface", { surface: listing.surface_m2 }) : null,
    listing.bedrooms ? labels.roomCount("bedrooms", listing.bedrooms) : null,
    ...listing.amenities.map(labels.amenity),
  ]
    .filter(Boolean)
    .join(" · ");

  const coverPhotoUrl =
    listing.cover_photo_url && isRemoteMediaUrl(listing.cover_photo_url)
      ? listing.cover_photo_url
      : null;

  return (
    <Link
      to={`/listings/${listing.id}`}
      className="group block h-full rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
    >
      <Card
        padding="none"
        className="flex h-full flex-col overflow-hidden transition-colors group-hover:border-border-strong"
      >
        <div className="relative aspect-4/3 overflow-hidden bg-primary-soft">
          {coverPhotoUrl ? (
            <img
              src={coverPhotoUrl}
              alt={listing.title}
              loading="lazy"
              className="size-full object-cover"
            />
          ) : (
            <div className="flex size-full items-center justify-center text-text-muted">
              <ImageOff className="size-8" aria-hidden="true" />
            </div>
          )}
          <span className="absolute top-3 left-3 rounded-sm bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink-900">
            {labels.type(listing.type)}
          </span>
          <ListingPrice
            price={listing.price}
            amenities={listing.amenities}
            className="absolute bottom-0 left-3 rounded-t-sm border border-b-0 border-brass-600 bg-surface px-3 py-2 text-[17px] leading-none font-bold text-ink-900"
            unitClassName="text-[11.5px] font-medium text-ink-500"
          />
        </div>
        <div className="flex flex-1 flex-col gap-1.5 p-4">
          <h3 className="truncate text-base font-bold text-ink-900">{listing.title}</h3>
          <p className="flex items-center gap-1.5 text-sm font-medium text-ink-500">
            <MapPin className="size-3.5 flex-none" aria-hidden="true" />
            <span className="truncate">{location}</span>
          </p>
          {features && <p className="truncate text-sm text-text">{features}</p>}
        </div>
        <p className="flex items-center gap-2 border-t border-border bg-paper-50 px-4 py-2.5 text-sm font-semibold text-ink-900">
          <span
            aria-hidden="true"
            className={cn(
              "size-2 rounded-full",
              listing.status === "available" ? "bg-success" : "bg-error"
            )}
          />
          {labels.availability(listing.status)}
        </p>
      </Card>
    </Link>
  );
}

export { ListingCard };
export type { ListingCardProps };
