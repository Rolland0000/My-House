import { useId } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { Images, Pencil } from "lucide-react";
import { Alert, Badge } from "../../../shared/components";
import { useListingLabels, VISIBILITY_BADGE_TONE } from "../labels";
import { listingVisibility, type ListingVisibility } from "../listingVisibility";
import { PublishListingAction } from "./PublishListingAction";

interface OwnerBarProps {
  listingId: string;
  publishedAt: string | null;
  hasPhoto: boolean;
}

const VISIBILITY_MESSAGE_KEY = {
  draft: "ownerBar.draftMessage",
  published: null,
  hidden: "ownerBar.hiddenMessage",
} as const satisfies Record<ListingVisibility, string | null>;

function OwnerBar({ listingId, publishedAt, hasPhoto }: OwnerBarProps) {
  const visibility = listingVisibility({ publishedAt, hasPhoto });
  const { t } = useTranslation("listings");
  const labels = useListingLabels();
  const isDraft = visibility === "draft";
  const messageKey =
    isDraft && !hasPhoto ? "ownerBar.draftWithoutPhoto" : VISIBILITY_MESSAGE_KEY[visibility];
  const message = messageKey && t(messageKey);
  const messageId = useId();

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
      <div className="flex items-center justify-between gap-3">
        <Badge tone={VISIBILITY_BADGE_TONE[visibility]}>{labels.visibility(visibility)}</Badge>
        <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
          <Link
            to={`/owner/listings/${listingId}/edit`}
            className="flex items-center gap-1 text-sm font-semibold text-ink-500 hover:text-ink-900 max-lg:min-h-11"
          >
            <Pencil className="size-4" aria-hidden="true" />
            {t("ownerBar.editListing")}
          </Link>
          <Link
            to={`/owner/listings/${listingId}/photos`}
            className="flex items-center gap-1 text-sm font-semibold text-ink-500 hover:text-ink-900 max-lg:min-h-11"
          >
            <Images className="size-4" aria-hidden="true" />
            {hasPhoto ? t("ownerBar.managePhotos") : t("ownerBar.addPhotosNext")}
          </Link>
          {isDraft && (
            <PublishListingAction
              listingId={listingId}
              hasPhoto={hasPhoto}
              describedById={messageId}
            />
          )}
        </div>
      </div>
      {message && (
        <Alert id={messageId} variant={visibility === "hidden" ? "warning" : "info"}>
          {message}
        </Alert>
      )}
    </div>
  );
}

export { OwnerBar };
