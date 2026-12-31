import { Link, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import { Building2, CirclePlus, House, Search, UserRound, type LucideIcon } from "lucide-react";
import { cn } from "../../shared/utils/cn";
import { SEARCH_PATH } from "../../shared/utils/searchPath";
import { OWNER_LISTINGS_PATH } from "../../shared/utils/siteLinks";
import { activeMobileTab, type MobileTab } from "./mobileNav";

interface MobileTabBarProps {
  /** `null` hides Publish, for an admin. */
  publishTo: string | null;
  isOwner: boolean;
  isAccountOpen: boolean;
  onAccountClick: () => void;
}

interface TabLink {
  tab: MobileTab;
  to: string;
  Icon: LucideIcon;
  label: string;
  shown?: boolean;
}

const tabClass = (isCurrent: boolean) =>
  cn(
    "flex flex-1 flex-col items-center justify-center gap-1 px-1 text-center text-[11px] leading-tight font-semibold",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-inset",
    isCurrent ? "text-ink-900 shadow-[inset_0_2px_0_var(--color-primary)]" : "text-ink-500"
  );

/** Stands in for the site header and footer below `lg`. Its height is `--mh-tab-bar-space`. */
export function MobileTabBar({
  publishTo,
  isOwner,
  isAccountOpen,
  onAccountClick,
}: MobileTabBarProps) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const current = isAccountOpen ? "account" : activeMobileTab(pathname, publishTo ?? "");

  const links: TabLink[] = [
    { tab: "home", to: "/", Icon: House, label: t("nav.tabs.home") },
    { tab: "search", to: SEARCH_PATH, Icon: Search, label: t("nav.tabs.search") },
    {
      tab: "publish",
      to: publishTo ?? "",
      Icon: CirclePlus,
      label: t("nav.tabs.publish"),
      shown: Boolean(publishTo),
    },
    {
      tab: "owner",
      to: OWNER_LISTINGS_PATH,
      Icon: Building2,
      label: t("nav.tabs.myProperties"),
      shown: isOwner,
    },
  ];

  return (
    <nav
      aria-label={t("nav.main")}
      className="mh-tab-bar fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] lg:hidden"
    >
      <ul className="flex h-16">
        {links
          .filter(({ shown = true }) => shown)
          .map(({ tab, to, Icon, label }) => (
            <li key={tab} className="flex flex-1">
              <Link
                to={to}
                aria-current={current === tab ? "page" : undefined}
                className={tabClass(current === tab)}
              >
                <Icon className="size-5" aria-hidden="true" />
                {label}
              </Link>
            </li>
          ))}
        <li className="flex flex-1">
          <button
            type="button"
            onClick={onAccountClick}
            aria-haspopup="dialog"
            aria-expanded={isAccountOpen}
            aria-current={current === "account" ? "page" : undefined}
            className={tabClass(current === "account")}
          >
            <UserRound className="size-5" aria-hidden="true" />
            {t("nav.tabs.account")}
          </button>
        </li>
      </ul>
    </nav>
  );
}
