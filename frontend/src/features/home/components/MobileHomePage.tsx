import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { ChevronRight, Search } from "lucide-react";
import { SEARCH_PATH, searchPath } from "../../../shared/utils/searchPath";
import { ABOUT_PATH, BECOME_OWNER_PATH, FEATURED_TYPES } from "../../../shared/utils/siteLinks";
import { useListingLabels } from "../../listings";
import { CitiesSection } from "./CitiesSection";
import { LatestListingsSection } from "./LatestListingsSection";

const FOCUS_RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus";

/** The home page below `lg`: search first, then cities and the latest listings. */
function MobileHomePage() {
  const { t } = useTranslation(["home", "common"]);
  const labels = useListingLabels();

  return (
    <>
      <section aria-labelledby="home-title" className="px-4 pt-6">
        <h1
          id="home-title"
          className="text-[1.75rem] leading-tight font-extrabold tracking-tight text-balance text-ink-900 font-stretch-[112%]"
        >
          {t("hero.title")}
        </h1>
        <Link
          to={SEARCH_PATH}
          state={{ focusSearch: true }}
          className={`mt-5 flex min-h-12 items-center gap-3 rounded-sm border border-border-strong bg-surface px-4 text-base text-ink-500 ${FOCUS_RING}`}
        >
          <Search className="size-5 flex-none text-ink-900" aria-hidden="true" />
          {t("mobile.searchEntry")}
        </Link>
        <ul
          aria-label={t("common:nav.byType")}
          className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none]"
        >
          {FEATURED_TYPES.map((type) => (
            <li key={type} className="flex-none">
              <Link
                to={searchPath({ type })}
                className={`flex min-h-10 items-center rounded-full border border-border-strong bg-surface px-4 text-sm font-semibold text-ink-900 ${FOCUS_RING}`}
              >
                {labels.type(type)}
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <CitiesSection />
      <LatestListingsSection />
      <nav aria-label={t("mobile.links")} className="px-4 pt-12 pb-8">
        <ul className="divide-y divide-border rounded-sm border border-border bg-surface">
          {[
            { to: BECOME_OWNER_PATH, label: t("common:nav.becomeOwner") },
            { to: ABOUT_PATH, label: t("common:nav.about") },
          ].map(({ to, label }) => (
            <li key={to}>
              <Link
                to={to}
                className={`flex min-h-12 items-center justify-between px-4 text-base font-semibold text-ink-900 ${FOCUS_RING}`}
              >
                {label}
                <ChevronRight className="size-5 text-ink-500" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}

export { MobileHomePage };
