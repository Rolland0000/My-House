import { useIsMutating } from "@tanstack/react-query";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { useFormatters } from "../../../shared/hooks/useFormatters";
import { Badge } from "../../../shared/components";
import { formatFullName } from "../../../shared/utils/format";
import { AVAILABILITY_BADGE_TONE, useListingLabels } from "../../listings";
import { ADMIN_VISIBILITY_TONE } from "../adminListingVisibilityBadge";
import { adminListingActionKey, type AdminListing } from "../api";
import { AdminDeleteListingAction } from "./AdminDeleteListingAction";

const CELL_CLASSES = "px-4 py-3 align-middle";

interface AdminListingRowProps {
  listing: AdminListing;
}

function AdminListingRow({ listing }: AdminListingRowProps) {
  const isActionPending = useIsMutating({ mutationKey: adminListingActionKey(listing.id) }) > 0;
  const { owner } = listing;
  const { t } = useTranslation("admin");
  const { formatDate } = useFormatters();
  const labels = useListingLabels();

  return (
    <tr className="border-b border-border last:border-b-0">
      <td className={`${CELL_CLASSES} max-w-56 font-semibold break-words text-text`}>
        {listing.title}
      </td>
      <td className={CELL_CLASSES}>
        <Link
          to={`/admin/listings?owner_id=${owner.id}`}
          className="font-semibold text-text underline hover:text-ink-900"
        >
          {formatFullName(owner.first_name, owner.last_name) || t("listings.unnamedOwner")}
        </Link>
        <p className="text-text-muted">{owner.email}</p>
      </td>
      <td className={`${CELL_CLASSES} text-text`}>{listing.city}</td>
      <td className={`${CELL_CLASSES} text-text`}>{labels.type(listing.type)}</td>
      <td className={CELL_CLASSES}>
        <Badge tone={AVAILABILITY_BADGE_TONE[listing.status]} className="whitespace-nowrap">
          {labels.availability(listing.status)}
        </Badge>
      </td>
      <td className={CELL_CLASSES}>
        <Badge tone={ADMIN_VISIBILITY_TONE[listing.visibility]} className="whitespace-nowrap">
          {t(`visibility.${listing.visibility}`)}
        </Badge>
      </td>
      <td className={`${CELL_CLASSES} whitespace-nowrap text-text-muted`}>
        {formatDate(listing.created_at)}
      </td>
      <td className={CELL_CLASSES}>
        <div className="flex items-center justify-end gap-4">
          {listing.visibility === "public" && (
            <Link
              to={`/listings/${listing.id}`}
              aria-label={t("listings.viewLabel", { title: listing.title })}
              className="text-sm font-semibold text-ink-500 hover:text-ink-900"
            >
              {t("listings.view")}
            </Link>
          )}
          <AdminDeleteListingAction
            listingId={listing.id}
            listingTitle={listing.title}
            disabled={isActionPending}
          />
        </div>
      </td>
    </tr>
  );
}

export { AdminListingRow };
export type { AdminListingRowProps };
