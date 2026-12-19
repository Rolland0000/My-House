import { Link, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Alert, DimensionRule, Spinner } from "../../../shared/components";
import { isNotFound } from "../../../shared/api/client";
import { formatFullName } from "../../../shared/utils/format";
import { isRemoteMediaUrl } from "../../../shared/utils/mediaUrl";
import { useAuth } from "../../auth";
import { ContactReveal, type ContactAccess } from "../../contact";
import { useProfile } from "../../profile";
import { useListing } from "../hooks/useListings";
import { useListingLabels } from "../labels";
import { ListingNotFound } from "./ListingNotFound";
import { ListingPrice } from "./ListingPrice";
import { OwnerAvatar } from "./OwnerAvatar";
import { OwnerBar } from "./OwnerBar";

function ListingDetail() {
  const { t } = useTranslation("listings");
  const labels = useListingLabels();
  const { id } = useParams<{ id: string }>();
  const { data, isPending, error } = useListing(id);
  const { status } = useAuth();
  const { data: profile } = useProfile({ enabled: status === "authenticated" });

  if (isPending) {
    return (
      <div className="flex justify-center py-24">
        <Spinner size="lg" label={t("detail.loading")} />
      </div>
    );
  }

  if (isNotFound(error)) {
    return <ListingNotFound />;
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-2xl p-6">
        <Alert variant="error" title={t("detail.loadErrorTitle")}>
          {t("feed.retryLater")}
        </Alert>
      </div>
    );
  }

  const listing = data.data;
  const displayableMedia = listing.media.filter((media) => isRemoteMediaUrl(media.url));
  const isOwner = status === "authenticated" && profile?.id === listing.owner.id;
  // Hidden until we know the viewer is not the owner, so it never flashes on their own listing.
  const showOwnerListingsLink =
    status === "anonymous" || (status === "authenticated" && !!profile && !isOwner);
  const contactAccess: ContactAccess =
    status === "anonymous"
      ? "sign-in"
      : status === "authenticated" && profile && !isOwner
        ? profile.role === "admin"
          ? "admin"
          : "reveal"
        : "hidden";

  const location = [listing.city, listing.neighborhood].filter(Boolean).join(" · ");
  const ownerName = formatFullName(listing.owner.first_name, listing.owner.last_name);
  const eyebrow = [
    labels.type(listing.type),
    listing.surface_m2 ? t("detail.surface", { surface: listing.surface_m2 }) : null,
    listing.rooms ? t("detail.rooms", { count: listing.rooms }) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 px-6 py-6">
      <Link
        to="/listings"
        className="flex w-fit items-center gap-1 text-sm font-semibold text-ink-500 hover:text-ink-900"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t("detail.back")}
      </Link>

      {displayableMedia.length > 0 ? (
        <div className="flex gap-2.5 overflow-x-auto">
          {displayableMedia.map((media, index) => (
            <img
              key={media.id}
              src={media.url}
              alt={t("detail.photoAlt", { index: index + 1, title: listing.title })}
              className="h-64 w-96 shrink-0 object-cover"
            />
          ))}
        </div>
      ) : (
        <div className="flex h-64 items-center justify-center bg-primary-soft text-text-muted">
          {t("detail.noPhotos")}
        </div>
      )}

      {isOwner && (
        <OwnerBar
          listingId={listing.id}
          publishedAt={listing.published_at ?? null}
          hasPhoto={listing.media.length > 0}
        />
      )}

      <div className="flex flex-col gap-4">
        <div>
          {eyebrow && <p className="mb-1.5 text-xs font-semibold text-ink-600">{eyebrow}</p>}
          <h1 className="text-2xl font-bold text-ink-900">{listing.title}</h1>
          <p className="mt-1 text-sm font-medium text-ink-500">{location}</p>
        </div>

        <div className="flex items-baseline gap-3">
          <ListingPrice
            price={listing.price}
            className="text-2xl font-bold text-ink-900"
            unitClassName="text-sm font-medium text-ink-500"
          />
        </div>

        {listing.status === "unavailable" && (
          <Alert variant="warning">{t("detail.unavailable")}</Alert>
        )}

        <DimensionRule width="full" />

        <p className="whitespace-pre-line text-text">{listing.description}</p>

        <DimensionRule width="full" />

        <div>
          <h2 className="mb-2 text-lg font-bold text-ink-900">{t("detail.ownerTitle")}</h2>
          <div className="flex items-center gap-3">
            <OwnerAvatar
              avatarUrl={listing.owner.avatar_url}
              firstName={listing.owner.first_name}
              lastName={listing.owner.last_name}
            />
            <div>
              <p className="font-semibold text-ink-900">{ownerName || t("detail.ownerRole")}</p>
              <p className="text-sm text-text-muted">{t("detail.ownerRole")}</p>
            </div>
          </div>
          {showOwnerListingsLink && (
            <Link
              to={{
                pathname: "/search",
                search: `?${new URLSearchParams({ owner_id: listing.owner.id })}`,
              }}
              className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-ink-900 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              {ownerName
                ? t("detail.otherListings", { name: ownerName })
                : t("detail.otherListingsUnnamed")}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          )}
          <ContactReveal listingId={listing.id} access={contactAccess} />
        </div>
      </div>
    </div>
  );
}

export { ListingDetail };
