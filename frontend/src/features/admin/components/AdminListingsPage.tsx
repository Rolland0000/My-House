import { useEffect, useMemo, useRef } from "react";
import { useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import {
  Alert,
  Button,
  EmptyState,
  OwnerFilterChip,
  Pagination,
  Select,
  Spinner,
} from "../../../shared/components";
import { cn } from "../../../shared/utils/cn";
import { ownerFilterName } from "../../../shared/utils/ownerFilter";
import { LISTING_STATUSES, useListingLabels } from "../../listings";
import {
  hasAdminListingsFilters,
  LISTING_VISIBILITIES,
  parseAdminListingsCriteria,
  toAdminListingsRequest,
  toAdminListingsUrlParams,
  type AdminListingsCriteria,
} from "../adminListingsCriteria";
import { useAdminListings } from "../hooks/useAdminListings";
import { AdminListingRow } from "./AdminListingRow";
import { AdminSearchBox } from "./AdminSearchBox";

const COLUMNS = ["title", "owner", "city", "type", "status", "visibility", "created"] as const;

function AdminListingsPage() {
  const { t } = useTranslation(["admin", "common"]);
  const labels = useListingLabels();
  const statusOptions = [
    { value: "", label: t("listings.allStatuses") },
    ...LISTING_STATUSES.map((status) => ({ value: status, label: labels.availability(status) })),
  ];
  const visibilityOptions = [
    { value: "", label: t("listings.allVisibilities") },
    ...LISTING_VISIBILITIES.map((visibility) => ({
      value: visibility,
      label: t(`visibility.${visibility}`),
    })),
  ];
  const [searchParams, setSearchParams] = useSearchParams();
  const criteria = useMemo(() => parseAdminListingsCriteria(searchParams), [searchParams]);
  const { data, isPending, isFetching, isPlaceholderData, error, refetch } = useAdminListings(
    toAdminListingsRequest(criteria)
  );
  const resultCountRef = useRef<HTMLParagraphElement>(null);
  const totalPages = data?.pagination.total_pages ?? 0;

  // A page past the end (e.g. after deletions) is swapped for the last one, without a history
  // entry. Placeholder data comes from other filters, so its page count doesn't apply.
  useEffect(() => {
    if (!isPlaceholderData && totalPages > 0 && criteria.page > totalPages) {
      setSearchParams(toAdminListingsUrlParams({ ...criteria, page: totalPages }), {
        replace: true,
      });
    }
  }, [criteria, isPlaceholderData, totalPages, setSearchParams]);

  function changeFilters(patch: Partial<AdminListingsCriteria>, replace = false) {
    setSearchParams(toAdminListingsUrlParams({ ...criteria, ...patch, page: 1 }), { replace });
  }

  function removeOwnerFilter() {
    changeFilters({ ownerId: "" });
    // The chip's button is about to unmount, which would drop keyboard focus to <body>.
    resultCountRef.current?.focus();
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-10">
      <h1 className="text-2xl font-bold text-ink-900">{t("listings.title")}</h1>

      <div className="flex flex-wrap items-center gap-3">
        <AdminSearchBox
          target={t("listings.searchTarget")}
          value={criteria.q}
          onSearch={(q, settled) => changeFilters({ q }, settled)}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Select
            aria-label={t("listings.statusFilter")}
            className="w-52"
            value={criteria.status}
            options={statusOptions}
            onChange={(event) =>
              changeFilters({ status: event.target.value as AdminListingsCriteria["status"] })
            }
          />
          <Select
            aria-label={t("listings.visibilityFilter")}
            className="w-52"
            value={criteria.visibility}
            options={visibilityOptions}
            onChange={(event) =>
              changeFilters({
                visibility: event.target.value as AdminListingsCriteria["visibility"],
              })
            }
          />
        </div>
      </div>

      {criteria.ownerId && (
        <OwnerFilterChip
          ownerName={ownerFilterName(criteria.ownerId, data?.data ?? [])}
          onRemove={removeOwnerFilter}
        />
      )}

      <div className="flex min-h-5 items-center gap-2 text-sm font-medium text-ink-500">
        <p ref={resultCountRef} tabIndex={-1} aria-live="polite">
          {data && t("listings.count", { count: data.pagination.total })}
        </p>
        {isPlaceholderData && <Spinner size="sm" label={t("common.updating")} />}
      </div>

      {error && (
        <Alert variant="error" title={t("listings.loadErrorTitle")}>
          <div className="flex flex-wrap items-center gap-3">
            <span>{t("common.retryLater")}</span>
            <Button variant="secondary" size="sm" isLoading={isFetching} onClick={() => refetch()}>
              {t("common:actions.retry")}
            </Button>
          </div>
        </Alert>
      )}

      {isPending ? (
        <div className="flex justify-center py-16">
          <Spinner size="lg" />
        </div>
      ) : data?.data.length ? (
        <>
          {/* Focusable so keyboard users can scroll the table sideways at tablet width.
              `relative` makes it clip the sr-only elements, which would otherwise widen the page. */}
          <div
            role="region"
            aria-label={t("listings.table")}
            aria-busy={isPlaceholderData}
            tabIndex={0}
            className={cn(
              "relative overflow-x-auto border border-border bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus",
              isPlaceholderData && "opacity-60"
            )}
          >
            <table className="w-full min-w-5xl text-left text-sm">
              <caption className="sr-only">{t("listings.caption")}</caption>
              <thead>
                <tr className="border-b border-border text-xs font-semibold text-text-muted">
                  {COLUMNS.map((column) => (
                    <th key={column} scope="col" className="px-4 py-3">
                      {t(`listings.columns.${column}`)}
                    </th>
                  ))}
                  <th scope="col" className="px-4 py-3">
                    <span className="sr-only">{t("common.actions")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.data.map((listing) => (
                  <AdminListingRow key={listing.id} listing={listing} />
                ))}
              </tbody>
            </table>
          </div>

          <Pagination
            page={criteria.page}
            totalPages={totalPages}
            onPageChange={(page) =>
              setSearchParams(toAdminListingsUrlParams({ ...criteria, page }))
            }
            className="justify-center"
          />
        </>
      ) : data?.pagination.total === 0 ? (
        hasAdminListingsFilters(criteria) ? (
          <EmptyState
            title={t("listings.emptyFilteredTitle")}
            primaryAction={{
              label: t("listings.clearFilters"),
              onClick: () => setSearchParams({}),
            }}
          />
        ) : (
          <EmptyState title={t("listings.emptyTitle")} description={t("listings.emptyText")} />
        )
      ) : null}
    </div>
  );
}

export { AdminListingsPage };
