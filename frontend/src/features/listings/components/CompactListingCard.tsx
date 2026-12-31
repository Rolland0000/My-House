import { Link } from "react-router";
import { ImageOff } from "lucide-react";
import { Badge } from "../../../shared/components";
import { cn } from "../../../shared/utils/cn";
import { cardImageUrl } from "../../../shared/utils/mediaUrl";
import { AVAILABILITY_BADGE_TONE, useListingLabels } from "../labels";
import type { ListingSummary } from "../api";
import { ListingPrice } from "./ListingPrice";

/** Card of the two- and three-column mobile grid. */
function CompactListingCard({ listing }: { listing: ListingSummary }) {
  const labels = useListingLabels();
  const photoUrl = cardImageUrl(listing.cover_card_url, listing.cover_photo_url);
  const isUnavailable = listing.status === "unavailable";

  return (
    <Link
      to={`/listings/${listing.id}`}
      className="flex flex-col gap-2 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
    >
      <div className="relative aspect-4/3 overflow-hidden rounded-sm bg-primary-soft">
        {photoUrl ? (
          <img
            src={photoUrl}
            alt=""
            loading="lazy"
            className={cn("size-full object-cover", isUnavailable && "opacity-50 grayscale")}
          />
        ) : (
          <div className="flex size-full items-center justify-center text-text-muted">
            <ImageOff className="size-6" aria-hidden="true" />
          </div>
        )}
        {isUnavailable && (
          <Badge tone={AVAILABILITY_BADGE_TONE.unavailable} className="absolute top-2 left-2">
            {labels.availability(listing.status)}
          </Badge>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-0.5">
        <h3 className="truncate text-sm font-bold text-ink-900">{listing.title}</h3>
        <p className="truncate text-xs text-ink-500">
          {[listing.neighborhood, listing.city].filter(Boolean).join(", ")}
        </p>
        <ListingPrice
          price={listing.price}
          amenities={listing.amenities}
          className="text-sm font-bold text-ink-900"
          unitClassName="text-xs font-medium text-ink-500"
        />
      </div>
    </Link>
  );
}

export { CompactListingCard };
