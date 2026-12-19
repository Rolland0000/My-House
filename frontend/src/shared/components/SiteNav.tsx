import {
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type PointerEvent,
} from "react";
import { Link, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import { ArrowRight, ChevronDown } from "lucide-react";
import { cn } from "../utils/cn";
import { LISTINGS_PATH, SEARCH_PATH, searchPath } from "../utils/searchPath";
import {
  ABOUT_PATH,
  ADD_PROPERTY_PATH,
  CONTACT_PATH,
  FEATURED_CITIES,
  FEATURED_TYPES,
  OWNER_LISTINGS_PATH,
  OWNER_REQUEST_PATH,
  OWNER_REQUEST_STATUS_PATH,
  UPCOMING_OFFERS,
  UPCOMING_SERVICES,
} from "../utils/siteLinks";

interface NavEntry {
  label: string;
  /** Without it, the entry is plain text with a "Soon" tag. */
  to?: string;
}

interface NavMenu {
  id: string;
  label: string;
  columns: { heading: string; entries: NavEntry[] }[];
  card: { title: string; text: string; linkLabel: string; to: string };
}

interface SiteNavProps {
  isOwner?: boolean;
}

/** Keeps the panel open while the pointer moves from the trigger into it. */
const HOVER_CLOSE_DELAY_MS = 160;

const FOCUS_RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus";

function useNavMenus(isOwner: boolean): NavMenu[] {
  const { t } = useTranslation(["common", "listings"]);
  return [
    {
      id: "rent",
      label: t("nav.rent"),
      columns: [
        {
          heading: t("nav.byType"),
          entries: FEATURED_TYPES.map((type) => ({
            label: t(`listings:type.${type}`),
            to: searchPath({ type }),
          })),
        },
        {
          heading: t("nav.byCity"),
          entries: FEATURED_CITIES.map(({ name }) => ({
            label: name,
            to: searchPath({ city: name }),
          })),
        },
        {
          heading: t("nav.browse"),
          entries: [
            { label: t("nav.allListings"), to: LISTINGS_PATH },
            { label: t("nav.advancedSearch"), to: SEARCH_PATH },
          ],
        },
      ],
      card: {
        title: t("nav.rentCard.title"),
        text: t("nav.rentCard.text"),
        linkLabel: t("nav.rentCard.link"),
        to: LISTINGS_PATH,
      },
    },
    {
      id: "services",
      label: t("nav.services"),
      columns: [
        {
          heading: t("upcoming.offersHeading"),
          entries: UPCOMING_OFFERS.map((offer) => ({ label: t(`upcoming.${offer}`) })),
        },
        {
          heading: t("upcoming.servicesHeading"),
          entries: UPCOMING_SERVICES.map((service) => ({ label: t(`upcoming.${service}`) })),
        },
      ],
      card: {
        title: t("nav.servicesCard.title"),
        text: t("nav.servicesCard.text"),
        linkLabel: t("nav.servicesCard.link"),
        to: CONTACT_PATH,
      },
    },
    {
      id: "owners",
      label: t("nav.ownersMenu"),
      columns: [
        {
          heading: t("nav.ownerSpace"),
          entries: isOwner
            ? [
                { label: t("nav.myProperties"), to: OWNER_LISTINGS_PATH },
                { label: t("nav.addProperty"), to: ADD_PROPERTY_PATH },
              ]
            : [
                { label: t("footer.becomeVerifiedOwner"), to: OWNER_REQUEST_PATH },
                { label: t("nav.followRequest"), to: OWNER_REQUEST_STATUS_PATH },
              ],
        },
      ],
      card: {
        title: t("nav.ownersCard.title"),
        text: t("nav.ownersCard.text"),
        linkLabel: t("nav.ownersCard.link"),
        to: ABOUT_PATH,
      },
    },
  ];
}

function usePlainLinks(): { label: string; to: string }[] {
  const { t } = useTranslation();
  return [
    { label: t("nav.about"), to: ABOUT_PATH },
    { label: t("nav.contact"), to: CONTACT_PATH },
  ];
}

function NavEntryItem({ entry, onNavigate }: { entry: NavEntry; onNavigate: () => void }) {
  const { t } = useTranslation();
  if (!entry.to) {
    return (
      <span className="flex min-h-10 items-center gap-2.5 text-base text-ink-500">
        {entry.label}
        <span className="rounded-sm bg-laterite-soft px-1.5 py-0.5 text-[11px] font-semibold text-laterite-600">
          {t("upcoming.badge")}
        </span>
      </span>
    );
  }
  return (
    <Link
      to={entry.to}
      onClick={onNavigate}
      className={cn(
        "flex min-h-10 items-center text-base font-medium text-ink-900 decoration-primary decoration-2 underline-offset-4 hover:underline",
        FOCUS_RING
      )}
    >
      {entry.label}
    </Link>
  );
}

function NavCard({ card, onNavigate }: { card: NavMenu["card"]; onNavigate: () => void }) {
  return (
    <div className="flex flex-col items-start bg-ink-900 p-6 text-white">
      <p className="text-[17px] leading-snug font-bold">{card.title}</p>
      <p className="mt-2 mb-5 text-base text-[#B8C0CE]">{card.text}</p>
      <Link
        to={card.to}
        onClick={onNavigate}
        className={cn(
          "group mt-auto flex min-h-10 items-center gap-2 text-base font-semibold text-white",
          FOCUS_RING
        )}
      >
        {card.linkLabel}
        <ArrowRight
          className="size-4 text-primary transition-transform duration-200 group-hover:translate-x-1"
          aria-hidden="true"
        />
      </Link>
    </div>
  );
}

/** Menus open on mouse hover, click, tap or Enter. Each panel spans the width of the header. */
function DesktopNav({ isOwner = false }: SiteNavProps) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const menus = useNavMenus(isOwner);
  const plainLinks = usePlainLinks();
  const [openId, setOpenId] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const closeTimer = useRef<number | undefined>(undefined);
  // Set when hovering opened the menu, so the click that follows leaves it open.
  const openedByHover = useRef(false);
  const panelId = useId();

  function close() {
    window.clearTimeout(closeTimer.current);
    setOpenId(null);
  }

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  useEffect(() => {
    if (!openId) return;
    function handlePointerDown(event: globalThis.PointerEvent) {
      if (!navRef.current?.contains(event.target as Node)) setOpenId(null);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || !openId) return;
      if (navRef.current?.contains(document.activeElement)) triggerRefs.current[openId]?.focus();
      setOpenId(null);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openId]);

  function handleTriggerEnter(event: PointerEvent, id: string) {
    if (event.pointerType !== "mouse") return;
    window.clearTimeout(closeTimer.current);
    if (openId === id) return;
    openedByHover.current = true;
    setOpenId(id);
  }

  function handlePointerLeave(event: PointerEvent) {
    if (event.pointerType !== "mouse") return;
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setOpenId(null), HOVER_CLOSE_DELAY_MS);
  }

  function handleClick(id: string) {
    const keepOpen = openedByHover.current;
    openedByHover.current = false;
    if (openId !== id) setOpenId(id);
    else if (!keepOpen) close();
  }

  function handleBlur(event: FocusEvent) {
    if (event.relatedTarget && !navRef.current?.contains(event.relatedTarget)) close();
  }

  return (
    <nav
      ref={navRef}
      aria-label={t("nav.main")}
      className="hidden flex-1 items-center gap-1 self-stretch lg:flex"
      onPointerEnter={() => window.clearTimeout(closeTimer.current)}
      onPointerLeave={handlePointerLeave}
      onBlur={handleBlur}
    >
      {menus.map((menu) => {
        const isOpen = menu.id === openId;
        return (
          <Fragment key={menu.id}>
            <button
              ref={(element) => {
                triggerRefs.current[menu.id] = element;
              }}
              type="button"
              aria-expanded={isOpen}
              aria-controls={isOpen ? panelId : undefined}
              onPointerEnter={(event) => handleTriggerEnter(event, menu.id)}
              onClick={() => handleClick(menu.id)}
              className={cn(
                "flex items-center gap-1.5 self-stretch border-b-2 px-3 text-base font-semibold whitespace-nowrap text-ink-900 transition-colors",
                FOCUS_RING,
                isOpen ? "border-primary" : "border-transparent"
              )}
            >
              {menu.label}
              <ChevronDown
                className={cn(
                  "size-3.5 text-ink-500 transition-transform duration-200",
                  isOpen && "rotate-180"
                )}
                aria-hidden="true"
              />
            </button>
            {isOpen && (
              <div
                id={panelId}
                className="absolute inset-x-0 top-full border-t border-border bg-surface shadow-elevated"
              >
                <div className="mx-auto flex max-w-[1112px] animate-mh-panel justify-between gap-10 px-7 py-8">
                  <div className="flex gap-16">
                    {menu.columns.map((column) => (
                      <div key={column.heading}>
                        <p className="mb-2 text-sm font-semibold text-ink-500">{column.heading}</p>
                        <ul>
                          {column.entries.map((entry) => (
                            <li key={entry.label}>
                              <NavEntryItem entry={entry} onNavigate={close} />
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                  <div className="flex w-80 flex-none *:flex-1">
                    <NavCard card={menu.card} onNavigate={close} />
                  </div>
                </div>
              </div>
            )}
          </Fragment>
        );
      })}
      {plainLinks.map((link) => (
        <Link
          key={link.to}
          to={link.to}
          aria-current={pathname === link.to ? "page" : undefined}
          onPointerEnter={(event) => event.pointerType === "mouse" && close()}
          className={cn(
            "flex items-center self-stretch border-b-2 px-3 text-base font-semibold whitespace-nowrap text-ink-900",
            FOCUS_RING,
            pathname === link.to ? "border-primary" : "border-transparent"
          )}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}

function MobileNav({ isOwner = false, onNavigate }: SiteNavProps & { onNavigate: () => void }) {
  const { t } = useTranslation();
  const menus = useNavMenus(isOwner);
  const plainLinks = usePlainLinks();

  return (
    <nav aria-label={t("nav.main")}>
      {menus.map((menu) => (
        <details key={menu.id} name="site-nav" className="group border-b border-border">
          <summary
            className={cn(
              "flex min-h-13 cursor-pointer list-none items-center justify-between text-[17px] font-semibold text-ink-900 [&::-webkit-details-marker]:hidden",
              FOCUS_RING
            )}
          >
            {menu.label}
            <ChevronDown
              className="size-4 text-ink-500 transition-transform duration-200 group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <div className="grid grid-cols-2 gap-x-6 gap-y-5 pb-5">
            {menu.columns.map((column) => (
              <div key={column.heading}>
                <p className="mb-1 text-sm font-semibold text-ink-500">{column.heading}</p>
                <ul>
                  {column.entries.map((entry) => (
                    <li key={entry.label}>
                      <NavEntryItem entry={entry} onNavigate={onNavigate} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <div className="col-span-2">
              <NavCard card={menu.card} onNavigate={onNavigate} />
            </div>
          </div>
        </details>
      ))}
      {plainLinks.map((link) => (
        <Link
          key={link.to}
          to={link.to}
          onClick={onNavigate}
          className={cn(
            "flex min-h-13 items-center border-b border-border text-[17px] font-semibold text-ink-900",
            FOCUS_RING
          )}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}

export { DesktopNav, MobileNav };
