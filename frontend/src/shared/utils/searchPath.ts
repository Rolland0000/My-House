export const SEARCH_PATH = "/search";
export const LISTINGS_PATH = "/listings";

export interface SearchLinkFilters {
  city?: string;
  neighborhood?: string;
  type?: string;
}

/** A link to the search page with these filters set; the page reads them from its URL. */
export function searchPath({ city, neighborhood, type }: SearchLinkFilters = {}): string {
  const params = new URLSearchParams();
  if (type) params.set("type", type);
  if (city?.trim()) params.set("city", city.trim());
  if (neighborhood?.trim()) params.set("neighborhood", neighborhood.trim());
  return params.size > 0 ? `${SEARCH_PATH}?${params}` : SEARCH_PATH;
}
