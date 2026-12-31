import {
  LISTING_STATUSES,
  LISTING_TYPES,
  PRICE_MAX,
  type ListingStatus,
  type ListingType,
} from "../listings";
import { parsePageParam } from "../../shared/utils/pageParam";
import { isUuid } from "../../shared/utils/uuid";
import type { SearchParams } from "./api";
import { PRICE_SLIDER, toPriceBounds, type PriceBounds } from "./priceRange";

/** Same limit as the API, counted in characters. */
export const MAX_KEYWORD_CHARS = 100;
const PRICE_PATTERN = /^\d+$/;

/** Nightly prices belong to furnished listings, monthly ones to the others; the API splits on it. */
export const PRICE_RATES = ["monthly", "nightly"] as const;
export type PriceRate = (typeof PRICE_RATES)[number];

export interface SearchCriteria {
  q: string;
  types: ListingType[];
  /** Ticked status boxes; the API gets a status filter only when exactly one is ticked. */
  statuses: ListingStatus[];
  /** `null` shows both kinds of listing; the price bounds only apply with a rate. */
  rate: PriceRate | null;
  /** Whole XAF; `null` means no bound. */
  priceMin: number | null;
  priceMax: number | null;
  city: string;
  neighborhood: string;
  ownerId: string;
  page: number;
}

export const EMPTY_CRITERIA: SearchCriteria = {
  q: "",
  types: [],
  statuses: [],
  rate: null,
  priceMin: null,
  priceMax: null,
  city: "",
  neighborhood: "",
  ownerId: "",
  page: 1,
};

/** Keeps the known values present in `raw`, deduplicated, in `known` order. */
function pickKnown<T extends string>(known: readonly T[], raw: string[]): T[] {
  return known.filter((value) => raw.includes(value));
}

function parsePrice(raw: string | null): number | null {
  if (!raw || !PRICE_PATTERN.test(raw)) return null;
  const price = Number(raw);
  return price <= PRICE_MAX ? price : null;
}

/** Reversed bounds are both dropped; the slider ends count as no bound. */
function parsePriceBounds(params: URLSearchParams): PriceBounds {
  const min = parsePrice(params.get("price_min"));
  const max = parsePrice(params.get("price_max"));
  if (min !== null && max !== null && min > max) return { priceMin: null, priceMax: null };
  return toPriceBounds(min ?? PRICE_SLIDER.min, max ?? PRICE_SLIDER.max);
}

/** A link from before the split may carry bounds alone: they were monthly rents. */
function parseRate(params: URLSearchParams, bounds: PriceBounds): PriceRate | null {
  const [rate] = pickKnown(PRICE_RATES, params.getAll("rate"));
  if (rate) return rate;
  return bounds.priceMin !== null || bounds.priceMax !== null ? "monthly" : null;
}

/** Reads the criteria from the URL; an invalid value counts as absent. */
export function parseSearchCriteria(params: URLSearchParams): SearchCriteria {
  const q = params.get("q")?.trim() ?? "";
  const ownerId = params.get("owner_id")?.trim() ?? "";
  const bounds = parsePriceBounds(params);
  return {
    q: [...q].length <= MAX_KEYWORD_CHARS ? q : "",
    types: pickKnown(LISTING_TYPES, params.getAll("type")),
    statuses: pickKnown(LISTING_STATUSES, params.getAll("status")),
    rate: parseRate(params, bounds),
    ...bounds,
    city: params.get("city")?.trim() ?? "",
    neighborhood: params.get("neighborhood")?.trim() ?? "",
    ownerId: isUuid(ownerId) ? ownerId : "",
    page: parsePageParam(params.get("page")),
  };
}

/** Writes the criteria in a fixed order, leaving out empty values and page 1. */
export function toUrlSearchParams(criteria: SearchCriteria): URLSearchParams {
  const params = new URLSearchParams();
  const q = criteria.q.trim();
  const city = criteria.city.trim();
  const neighborhood = criteria.neighborhood.trim();
  if (q) params.set("q", q);
  for (const type of pickKnown(LISTING_TYPES, criteria.types)) params.append("type", type);
  for (const status of pickKnown(LISTING_STATUSES, criteria.statuses)) {
    params.append("status", status);
  }
  if (criteria.rate) {
    params.set("rate", criteria.rate);
    if (criteria.priceMin !== null) params.set("price_min", String(criteria.priceMin));
    if (criteria.priceMax !== null) params.set("price_max", String(criteria.priceMax));
  }
  if (city) params.set("city", city);
  if (neighborhood) params.set("neighborhood", neighborhood);
  if (criteria.ownerId) params.set("owner_id", criteria.ownerId);
  if (criteria.page > 1) params.set("page", String(criteria.page));
  return params;
}

export function toSearchRequest(criteria: SearchCriteria): SearchParams {
  const request: SearchParams = { page: criteria.page };
  const q = criteria.q.trim();
  const city = criteria.city.trim();
  const neighborhood = criteria.neighborhood.trim();
  if (q) request.q = q;
  if (criteria.types.length > 0) request.types = pickKnown(LISTING_TYPES, criteria.types);
  if (criteria.statuses.length === 1) request.status = criteria.statuses[0];
  if (criteria.rate) {
    request.rate = criteria.rate;
    if (criteria.priceMin !== null) request.priceMin = criteria.priceMin;
    if (criteria.priceMax !== null) request.priceMax = criteria.priceMax;
  }
  if (city) request.city = city;
  if (neighborhood) request.neighborhood = neighborhood;
  if (criteria.ownerId) request.ownerId = criteria.ownerId;
  return request;
}

/** True when anything other than the page narrows the results. */
export function hasSearchCriteria(criteria: SearchCriteria): boolean {
  return toUrlSearchParams({ ...criteria, page: 1 }).size > 0;
}

/** Filter groups in use, keyword and owner aside: the count shown on the mobile "Filters" chip. */
export function countActiveFilters(criteria: SearchCriteria): number {
  const { types, rate, statuses, city, neighborhood } = criteria;
  return [types.length > 0, rate, statuses.length > 0, city || neighborhood].filter(Boolean).length;
}
