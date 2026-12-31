import { LISTINGS_PATH, SEARCH_PATH } from "../../shared/utils/searchPath";
import { OWNER_LISTINGS_PATH } from "../../shared/utils/siteLinks";

export type MobileTab = "home" | "search" | "publish" | "owner" | "account";

export const PROFILE_PATH = "/profile";

/** Pages reached from the tab bar, which show no back button. */
const MAIN_SECTION_PATHS: string[] = ["/", SEARCH_PATH, LISTINGS_PATH, OWNER_LISTINGS_PATH];

export const isMainSection = (pathname: string) => MAIN_SECTION_PATHS.includes(pathname);

export function activeMobileTab(pathname: string, publishTo: string): MobileTab | null {
  if (pathname === "/") return "home";
  if (pathname === SEARCH_PATH || pathname === LISTINGS_PATH) return "search";
  if (pathname === publishTo) return "publish";
  if (pathname === PROFILE_PATH) return "account";
  if (pathname.startsWith(OWNER_LISTINGS_PATH)) return "owner";
  return null;
}

/** Where the back button leads when the page was opened directly, from a shared link. */
export const backFallbackPath = (pathname: string) =>
  pathname.startsWith(`${OWNER_LISTINGS_PATH}/`) ? OWNER_LISTINGS_PATH : "/";
