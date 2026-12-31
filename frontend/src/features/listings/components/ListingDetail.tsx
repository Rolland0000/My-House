import { Link, useLocation, useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowRight, MapPin } from "lucide-react";
import { Alert, Card, Spinner } from "../../../shared/components";
import { isNotFound } from "../../../shared/api/client";
import { cn } from "../../../shared/utils/cn";
import { formatFullName } from "../../../shared/utils/format";
import { isRemoteMediaUrl } from "../../../shared/utils/mediaUrl";
import { LISTINGS_PATH } from "../../../shared/utils/searchPath";
import { OWNER_LISTINGS_PATH } from "../../../shared/utils/siteLinks";
import { useAuth } from "../../auth";
import { ContactReveal, type ContactAccess } from "../../contact";
import { useProfile } from "../../profile";
import { useListing } from "../hooks/useListings";
import { useListingLabels } from "../labels";
import { ListingFeatures } from "./ListingFeatures";
import { ListingNotFound } from "./ListingNotFound";
import { ListingPrice } from "./ListingPrice";
import { OwnerAvatar } from "./OwnerAvatar";
import { OwnerBar } from "./OwnerBar";
import { PhotoStrip } from "./PhotoStrip";
import { PhotoViewer } from "./PhotoViewer";

function ListingDetail() {
  const { t } = useTranslation("listings");
  const labels = useListingLabels();
  const { id } = useParams<{ id: string }>();
  const routeLocation = useLocation();
  const navigate = useNavigate();
  const { data, isPending, error } = useListing(id);
  const { status } = useAuth();
  const { data: profile, isError: isProfileError } = useProfile({
    enabled: status === "authenticated",
  });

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
  const photos = displayableMedia.map((media, index) => ({
    id: media.id,
    url: media.url,
    alt: t("detail.photoAlt", { index: index + 1, title: listing.title }),
  }));
  // The viewer lives in its own history entry, so the system back action closes it.
  const viewerIndex: unknown = (routeLocation.state as { photo?: unknown } | null)?.photo;
  const viewerPhoto = typeof viewerIndex === "number" ? photos[viewerIndex] : undefined;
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
  // Until the profile loads, the back link has no destination yet: it would change under the cursor.
  const isViewerKnown =
    status === "anonymous" || (status === "authenticated" && (!!profile || isProfileError));

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 px-6 py-6 max-lg:pb-28">
      <Link
        to={isOwner ? OWNER_LISTINGS_PATH : LISTINGS_PATH}
        className={cn(
          "flex w-fit items-center gap-1 rounded-sm text-sm font-semibold text-ink-500 hover:text-ink-900 focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none",
          !isViewerKnown && "invisible"
        )}
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {isOwner ? t("detail.backToSpace") : t("detail.back")}
      </Link>

      {photos.length > 0 ? (
        <>
          <div className="-mx-6 lg:hidden">
            <PhotoStrip
              photos={photos}
              onOpen={(index) => navigate(routeLocation, { state: { photo: index } })}
            />
          </div>
          <div className="hidden gap-2.5 overflow-x-auto lg:flex">
            {photos.map((photo) => (
              <img
                key={photo.id}
                src={photo.url}
                alt={photo.alt}
                className="h-64 w-96 shrink-0 object-cover"
              />
            ))}
          </div>
        </>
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

      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div className="min-w-0">
          <p className="mb-1.5 text-sm font-semibold text-ink-600">{labels.type(listing.type)}</p>
          <h1 className="text-2xl font-bold text-ink-900">{listing.title}</h1>
          <p className="mt-1.5 flex items-center gap-1.5 text-base font-medium text-ink-500">
            <MapPin className="size-4 flex-none" aria-hidden="true" />
            {location}
          </p>
        </div>
        <ListingPrice
          price={listing.price}
          amenities={listing.amenities}
          className="text-2xl font-bold text-ink-900"
          unitClassName="text-sm font-medium text-ink-500"
        />
      </header>

      {listing.status === "unavailable" && (
        <Alert variant="warning">{t("detail.unavailable")}</Alert>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <Card className="flex flex-col gap-6">
          <ListingFeatures listing={listing} />
          <section aria-labelledby="listing-more">
            <h2 id="listing-more" className="mb-2 text-[17px] font-bold text-ink-900">
              {t("detail.moreDetails")}
            </h2>
            <p className="selectable leading-relaxed whitespace-pre-line text-text">
              {listing.description}
            </p>
          </section>
        </Card>

        <Card className="lg:sticky lg:top-22">
          <h2 className="mb-3 text-[17px] font-bold text-ink-900">{t("detail.ownerTitle")}</h2>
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
              className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-ink-900 underline-offset-4 max-lg:min-h-11 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              {ownerName
                ? t("detail.otherListings", { name: ownerName })
                : t("detail.otherListingsUnnamed")}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          )}
          <ContactReveal listingId={listing.id} access={contactAccess} />
        </Card>
      </div>

      {/* Below lg the price and the contact action stay in view, above the tab bar. */}
      <div className="fixed inset-x-0 bottom-(--mh-tab-bar-space) z-30 flex items-center justify-between gap-3 border-t border-border bg-surface py-3 pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))] lg:hidden">
        <ListingPrice
          price={listing.price}
          amenities={listing.amenities}
          className="min-w-0 text-[17px] font-bold text-ink-900"
          unitClassName="text-sm font-medium text-ink-500"
        />
        <ContactReveal listingId={listing.id} access={contactAccess} compact />
      </div>

      {viewerPhoto && (
        <PhotoViewer src={viewerPhoto.url} alt={viewerPhoto.alt} onClose={() => navigate(-1)} />
      )}
    </div>
  );
}

export { ListingDetail };
