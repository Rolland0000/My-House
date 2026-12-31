import { Link, useLocation, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { ArrowLeft } from "lucide-react";
import { backFallbackPath, isMainSection } from "./mobileNav";

const FOCUS_RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus";

/** Stands in for the site header below `lg`; outside the main sections it adds a back button. */
export function MobileTopBar() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  // React Router numbers its history entries: 0 means this page opened the visit.
  function goBack() {
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1);
    else navigate(backFallbackPath(pathname), { replace: true });
  }

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface pt-[env(safe-area-inset-top)] lg:hidden">
      <div className="flex h-14 items-center px-2">
        {!isMainSection(pathname) && (
          <button
            type="button"
            onClick={goBack}
            aria-label={t("actions.back")}
            className={`flex size-11 items-center justify-center text-ink-900 ${FOCUS_RING}`}
          >
            <ArrowLeft className="size-5" aria-hidden="true" />
          </button>
        )}
        <Link to="/" className={`flex items-baseline gap-1.5 px-2 py-2 ${FOCUS_RING}`}>
          <span className="text-[19px] font-extrabold tracking-tight text-ink-900">MY HOUSE</span>
          <span className="size-1.5 bg-primary" aria-hidden="true" />
        </Link>
      </div>
    </header>
  );
}
