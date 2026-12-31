import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  DimensionRule,
  EmptyState,
  Input,
  Pagination,
  Select,
  Skeleton,
} from "../../../shared/components";
import { cn } from "../../../shared/utils/cn";
import {
  TEXT_FILTER_DEBOUNCE_MS,
  useDebouncedValue,
} from "../../../shared/hooks/useDebouncedValue";
import { usePagination } from "../../../shared/hooks/usePagination";
import { useListings } from "../hooks/useListings";
import { hasActiveFilters, toFeedFilters } from "../feedFilters";
import { LISTING_STATUSES, LISTING_TYPES, useListingLabels } from "../labels";
import { ListingCard } from "./ListingCard";
import type { ListingStatus, ListingType } from "../api";

function ListingFeed() {
  const { t } = useTranslation("listings");
  const labels = useListingLabels();
  const typeOptions = [
    { value: "", label: t("feed.allTypes") },
    ...LISTING_TYPES.map((value) => ({ value, label: labels.type(value) })),
  ];
  const statusOptions = [
    { value: "", label: t("feed.allStatuses") },
    ...LISTING_STATUSES.map((value) => ({ value, label: labels.availability(value) })),
  ];
  const [cityInput, setCityInput] = useState("");
  const [neighborhoodInput, setNeighborhoodInput] = useState("");
  const [type, setType] = useState<ListingType | "">("");
  const [status, setStatus] = useState<ListingStatus | "">("");

  // An emptied field applies at once, so "Clear filters" sends a single request.
  const city = useDebouncedValue(cityInput, cityInput ? TEXT_FILTER_DEBOUNCE_MS : 0);
  const neighborhood = useDebouncedValue(
    neighborhoodInput,
    neighborhoodInput ? TEXT_FILTER_DEBOUNCE_MS : 0
  );

  const filters = useMemo(
    () => toFeedFilters({ city, neighborhood, type, status }),
    [city, neighborhood, type, status]
  );
  const { page, setPage } = usePagination(JSON.stringify(filters));

  const { data, isPending, isPlaceholderData, error } = useListings({ ...filters, page });

  const filtersActive = hasActiveFilters(filters);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-7 py-8">
      <div>
        <h1 className="text-2xl font-bold text-ink-900">{t("feed.title")}</h1>
        <DimensionRule width={120} className="mt-3.5" />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Input
          value={cityInput}
          onChange={(event) => setCityInput(event.target.value)}
          placeholder={t("feed.cityPlaceholder")}
          aria-label={t("feed.cityLabel")}
          className="max-w-xs"
        />
        <Input
          value={neighborhoodInput}
          onChange={(event) => setNeighborhoodInput(event.target.value)}
          placeholder={t("feed.neighborhoodPlaceholder")}
          aria-label={t("feed.neighborhoodLabel")}
          className="max-w-xs"
        />
        <Select
          value={type}
          onChange={(event) => setType(event.target.value as ListingType | "")}
          options={typeOptions}
          aria-label={t("feed.typeLabel")}
          className="max-w-xs"
        />
        <Select
          value={status}
          onChange={(event) => setStatus(event.target.value as ListingStatus | "")}
          options={statusOptions}
          aria-label={t("feed.statusLabel")}
          className="max-w-xs"
        />
        <span className="flex-1" />
        {data && data.pagination.total_pages > 0 && (
          <span className="text-sm font-medium text-ink-500">
            {t("feed.summary", {
              count: data.pagination.total,
              page: data.pagination.page,
              totalPages: data.pagination.total_pages,
            })}
          </span>
        )}
      </div>

      {error && (
        <Alert variant="error" title={t("feed.loadErrorTitle")}>
          {t("feed.retryLater")}
        </Alert>
      )}

      {isPending ? (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} variant="card" />
          ))}
        </div>
      ) : data && data.data.length > 0 ? (
        <div
          className={cn(
            "grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3",
            isPlaceholderData && "opacity-60"
          )}
        >
          {data.data.map((listing) => (
            <ListingCard key={listing.id} listing={listing} />
          ))}
        </div>
      ) : data ? (
        <EmptyState
          title={filtersActive ? t("feed.emptyFilteredTitle") : t("feed.emptyTitle")}
          description={filtersActive ? t("feed.emptyFilteredText") : t("feed.emptyText")}
          secondaryAction={
            filtersActive
              ? {
                  label: t("feed.clearFilters"),
                  onClick: () => {
                    setCityInput("");
                    setNeighborhoodInput("");
                    setType("");
                    setStatus("");
                  },
                }
              : undefined
          }
        />
      ) : null}

      {data && data.pagination.total_pages > 1 && (
        <Pagination
          page={data.pagination.page}
          totalPages={data.pagination.total_pages}
          onPageChange={setPage}
          className="self-center"
        />
      )}
    </div>
  );
}

export { ListingFeed };
