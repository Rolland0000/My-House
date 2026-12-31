import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useLocation, useNavigate, useNavigationType, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { Search, Share2, SlidersHorizontal } from "lucide-react";
import {
  Alert,
  Button,
  EmptyState,
  Modal,
  OwnerFilterChip,
  Skeleton,
  Spinner,
  useToast,
} from "../../../shared/components";
import { useFormatters } from "../../../shared/hooks/useFormatters";
import { cn } from "../../../shared/utils/cn";
import { PRICE_CURRENCY } from "../../../shared/utils/format";
import { ownerFilterName } from "../../../shared/utils/ownerFilter";
import { LISTINGS_PATH, SEARCH_PATH } from "../../../shared/utils/searchPath";
import { CompactListingCard, useListingLabels } from "../../listings";
import { searchListings } from "../api";
import { PRICE_SLIDER } from "../priceRange";
import {
  countActiveFilters,
  EMPTY_CRITERIA,
  hasSearchCriteria,
  parseSearchCriteria,
  toSearchRequest,
  toUrlSearchParams,
  type SearchCriteria,
} from "../searchCriteria";
import { FilterPanel, type FilterSection } from "./FilterPanel";
import { SearchBar } from "./SearchBar";

type SheetSection = FilterSection | "all";

/** Loaded pages stay fresh this long, so coming back from a listing shows them without a refetch. */
const RESULTS_STALE_MS = 5 * 60_000;
const LOAD_AHEAD_MARGIN = "600px";
const SKELETON_CARD_COUNT = 6;
const GRID_CLASSES = "grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3";
const ICON_BUTTON_CLASSES =
  "flex size-11 items-center justify-center rounded-sm text-ink-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus";

/** Window scroll of each history entry, restored when going back to it. */
const savedScroll = new Map<string, number>();

/** Restores the scroll of a history entry reached with back or forward, once its results show. */
function useScrollMemory(isReady: boolean) {
  const { key } = useLocation();
  const navigationType = useNavigationType();
  const restoredKey = useRef<string | null>(null);

  // A layout effect detaches before the next page's DOM can clamp the position it records.
  useLayoutEffect(() => {
    const save = () => savedScroll.set(key, window.scrollY);
    window.addEventListener("scroll", save, { passive: true });
    return () => window.removeEventListener("scroll", save);
  }, [key]);

  useLayoutEffect(() => {
    if (!isReady || restoredKey.current === key) return;
    restoredKey.current = key;
    const scrollY = savedScroll.get(key);
    if (navigationType === "POP" && scrollY !== undefined) window.scrollTo(0, scrollY);
  }, [isReady, key, navigationType]);
}

interface FiltersSheetProps {
  criteria: SearchCriteria;
  section: SheetSection;
  title: string;
  onApply: (criteria: SearchCriteria) => void;
  onClose: () => void;
}

/** Edits a copy of the criteria, applied with "Show results". */
function FiltersSheet({ criteria, section, title, onApply, onClose }: FiltersSheetProps) {
  const { t } = useTranslation("search");
  const [draft, setDraft] = useState(criteria);
  const [draftResetKey, setDraftResetKey] = useState(0);

  return (
    <Modal isOpen onClose={onClose} placement="bottom" title={title}>
      <FilterPanel
        criteria={draft}
        section={section}
        draftResetKey={draftResetKey}
        onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
        onClearAll={() => {
          setDraftResetKey((key) => key + 1);
          setDraft(EMPTY_CRITERIA);
        }}
      />
      <div className="sticky -bottom-6 -mx-6 mt-6 border-t border-border bg-surface px-6 py-4">
        <Button className="w-full" onClick={() => onApply(draft)}>
          {t("mobile.showResults")}
        </Button>
      </div>
    </Modal>
  );
}

/** The feed and the search below `lg`: chips over an endless two- or three-column grid. */
function MobileListingScreen() {
  const { t } = useTranslation(["search", "listings", "common"]);
  const labels = useListingLabels();
  const { formatPrice } = useFormatters();
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // Pages load as the list scrolls, so a page number from a desktop link is ignored.
  const criteria = useMemo(
    () => ({ ...parseSearchCriteria(searchParams), page: 1 }),
    [searchParams]
  );
  const request = useMemo(() => toSearchRequest(criteria), [criteria]);
  const [sheet, setSheet] = useState<SheetSection | null>(null);
  // The flag stays in the history entry, so back or a reload must not re-open the keyboard.
  const [isSearchOpen, setIsSearchOpen] = useState(
    useNavigationType() === "PUSH" && Boolean(location.state?.focusSearch)
  );
  const searchBarRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const {
    data,
    error,
    isPending,
    isFetching,
    isFetchingNextPage,
    isFetchNextPageError,
    hasNextPage,
    fetchNextPage,
    refetch,
  } = useInfiniteQuery({
    queryKey: ["listings", "search", "infinite", request],
    queryFn: ({ pageParam }) => searchListings({ ...request, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: ({ pagination }) =>
      pagination.page < pagination.total_pages ? pagination.page + 1 : undefined,
    staleTime: RESULTS_STALE_MS,
  });
  // A listing published while scrolling shifts the pages, so one may come back twice.
  const listings = [
    ...new Map(
      data?.pages.flatMap((page) => page.data).map((row) => [row.id, row] as const)
    ).values(),
  ];
  useScrollMemory(Boolean(data));

  // Waits for any fetch, so loading more never cancels a background refetch.
  const canLoadMore = hasNextPage && !isFetching && !isFetchNextPageError;
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !canLoadMore) return;
    const observer = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && fetchNextPage(),
      { rootMargin: LOAD_AHEAD_MARGIN }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [canLoadMore, fetchNextPage]);

  useEffect(() => {
    if (isSearchOpen) searchBarRef.current?.querySelector("input")?.focus();
  }, [isSearchOpen]);

  // Filtered results live on /search, so a shared link opens them on any screen size.
  function apply(next: SearchCriteria) {
    setSheet(null);
    const search = toUrlSearchParams(next).toString();
    if (search !== toUrlSearchParams(criteria).toString()) navigate(`${SEARCH_PATH}?${search}`);
  }

  async function share() {
    const url = window.location.href;
    if (navigator.share) {
      // Rejects when the visitor closes the menu, which needs no message.
      await navigator.share({ url }).catch(() => {});
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      showToast(t("mobile.linkCopied"), { variant: "success" });
    } catch {
      showToast(t("mobile.copyFailed"), { variant: "error" });
    }
  }

  const { types, rate, priceMin, priceMax } = criteria;
  const place = [criteria.city, criteria.neighborhood].filter(Boolean).join(" · ");
  const priceLabel = !rate
    ? t("mobile.price")
    : priceMin === null && priceMax === null
      ? t(`rate.${rate}`)
      : `${formatPrice(priceMin ?? PRICE_SLIDER.min)} – ${formatPrice(priceMax ?? PRICE_SLIDER.max)}${priceMax === null ? "+" : ""} ${PRICE_CURRENCY}`;
  const filterCount = countActiveFilters(criteria);
  const sheetTitles: Record<SheetSection, string> = {
    all: t("filters"),
    type: t("panel.type"),
    price: t("mobile.price"),
    place: t("mobile.place"),
  };
  const chips: { section: SheetSection; label: string; isActive: boolean }[] = [
    {
      section: "type",
      label: types.length
        ? `${labels.type(types[0])}${types.length > 1 ? ` +${types.length - 1}` : ""}`
        : t("panel.type"),
      isActive: types.length > 0,
    },
    { section: "place", label: place || t("panel.city"), isActive: Boolean(place) },
    { section: "price", label: priceLabel, isActive: rate !== null },
    {
      section: "all",
      label: filterCount ? `${t("filters")} (${filterCount})` : t("filters"),
      isActive: filterCount > 0,
    },
  ];
  const hasCriteria = hasSearchCriteria(criteria);

  return (
    <div className="flex flex-col gap-4 px-4 py-4">
      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-bold text-ink-900">
            {location.pathname === LISTINGS_PATH
              ? t("listings:feed.title")
              : t("mobile.resultsTitle")}
          </h1>
          <p aria-live="polite" className="min-h-5 text-sm font-medium text-ink-500">
            {data && t("results.count", { count: data.pages[0].pagination.total })}
          </p>
        </div>
        <button
          type="button"
          aria-label={t("mobile.share")}
          onClick={share}
          className={ICON_BUTTON_CLASSES}
        >
          <Share2 className="size-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label={t("mobile.keywordSearch")}
          aria-expanded={isSearchOpen || Boolean(criteria.q)}
          onClick={() =>
            criteria.q
              ? searchBarRef.current?.querySelector("input")?.focus()
              : setIsSearchOpen((open) => !open)
          }
          className={ICON_BUTTON_CLASSES}
        >
          <Search className="size-5" aria-hidden="true" />
        </button>
      </div>

      {(isSearchOpen || criteria.q) && (
        <div ref={searchBarRef}>
          <SearchBar value={criteria.q} onSubmit={(q) => apply({ ...criteria, q })} />
        </div>
      )}

      <ul
        aria-label={t("filters")}
        className="-mx-4 -my-1 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none]"
      >
        {chips.map(({ section, label, isActive }) => (
          <li key={section} className="flex-none">
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => setSheet(section)}
              className={cn(
                "flex min-h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus",
                isActive
                  ? "border-ink-900 bg-ink-900 text-white"
                  : "border-border-strong bg-surface text-ink-900"
              )}
            >
              {section === "all" && <SlidersHorizontal className="size-4" aria-hidden="true" />}
              {label}
            </button>
          </li>
        ))}
      </ul>

      {criteria.ownerId && (
        <OwnerFilterChip
          ownerName={ownerFilterName(criteria.ownerId, listings)}
          onRemove={() => apply({ ...criteria, ownerId: "" })}
        />
      )}

      {isPending ? (
        <div className={GRID_CLASSES}>
          {Array.from({ length: SKELETON_CARD_COUNT }).map((_, index) => (
            <Skeleton key={index} variant="card" />
          ))}
        </div>
      ) : error && !data ? (
        <Alert variant="error" title={t("results.loadErrorTitle")}>
          <Button variant="secondary" size="sm" isLoading={isFetching} onClick={() => refetch()}>
            {t("common:actions.retry")}
          </Button>
        </Alert>
      ) : listings.length === 0 ? (
        <EmptyState
          title={hasCriteria ? t("results.emptyMatchTitle") : t("results.emptyTitle")}
          description={hasCriteria ? t("results.emptyMatchText") : t("results.emptyText")}
          secondaryAction={
            hasCriteria
              ? { label: t("panel.clearAll"), onClick: () => apply(EMPTY_CRITERIA) }
              : undefined
          }
        />
      ) : (
        <ul className={GRID_CLASSES}>
          {listings.map((listing) => (
            <li key={listing.id}>
              <CompactListingCard listing={listing} />
            </li>
          ))}
        </ul>
      )}

      {isFetchingNextPage && (
        <Spinner size="md" label={t("mobile.loadingMore")} className="self-center" />
      )}
      {isFetchNextPageError && !isFetchingNextPage && (
        <div role="alert" className="flex flex-col items-center gap-2 text-sm text-ink-500">
          {t("mobile.loadMoreError")}
          <Button variant="secondary" size="sm" onClick={() => fetchNextPage()}>
            {t("common:actions.retry")}
          </Button>
        </div>
      )}
      <div ref={sentinelRef} aria-hidden="true" />

      {sheet && (
        <FiltersSheet
          criteria={criteria}
          section={sheet}
          title={sheetTitles[sheet]}
          onApply={apply}
          onClose={() => setSheet(null)}
        />
      )}
    </div>
  );
}

export { MobileListingScreen };
