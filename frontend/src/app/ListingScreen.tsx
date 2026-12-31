import { lazy } from "react";
import { useLocation } from "react-router";
import { useIsDesktop } from "../shared/hooks/useIsDesktop";
import { LISTINGS_PATH } from "../shared/utils/searchPath";

const ListingFeed = lazy(() =>
  import("../features/listings/components/ListingFeed").then((m) => ({ default: m.ListingFeed }))
);
const SearchPage = lazy(() =>
  import("../features/search/components/SearchPage").then((m) => ({ default: m.SearchPage }))
);
const MobileListingScreen = lazy(() =>
  import("../features/search/components/MobileListingScreen").then((m) => ({
    default: m.MobileListingScreen,
  }))
);

/** Mounts only the screen of the current width, so the other one fetches nothing. One
 *  component for both routes keeps the mobile screen mounted when a filter moves it to /search. */
function ListingScreen() {
  const Desktop = useLocation().pathname === LISTINGS_PATH ? ListingFeed : SearchPage;
  return useIsDesktop() ? <Desktop /> : <MobileListingScreen />;
}

export { ListingScreen };
