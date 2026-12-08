import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { ChevronDown, LayoutDashboard, Menu, X } from "lucide-react";
import { Badge } from "./Badge";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { cn } from "../utils/cn";
import { useLoginPath } from "../hooks/useLoginPath";

type SiteHeaderRole = "public" | "seeker" | "owner" | "admin";

interface SiteHeaderUser {
  initials: string;
  name: string;
}

interface SiteHeaderProps {
  role: SiteHeaderRole;
  user?: SiteHeaderUser | null;
  /** Seeker only — shows the "Owner request pending" badge. */
  ownerRequestStatus?: "pending" | null;
  /** Seeker only — shows the "Become an owner" CTA (no request yet, the last one rejected, or owner access withdrawn). */
  ownerRequestCta?: boolean;
  /** Owner only — no data source yet, accepted for a future verified-owner chip. */
  verified?: boolean;
  /** An admin browsing the public site — shows the shortcut back to the back office. */
  showAdminLink?: boolean;
  /** Admin only — the signed-in admin's email, shown in the bar. */
  adminEmail?: string;
  /** Admin only — count of pending owner requests, shown as a badge on the nav item. */
  pendingRequestCount?: number;
  onSignOut?: () => void;
}

interface NavLinkSpec {
  label: string;
  to?: string;
  current?: boolean;
}

const wordmark = (
  <Link to="/" className="flex flex-none items-baseline gap-1.5">
    <span className="text-[19px] font-extrabold tracking-tight text-ink-900">MY HOUSE</span>
    <span className="size-1.5 bg-primary" aria-hidden="true" />
  </Link>
);

const ABOUT_PATH = "/about";
const CONTACT_PATH = "/contact";
const ADMIN_HOME_PATH = "/admin";

/** A nav item with no real route yet renders as inert text — never a dead link. */
function NavItem({ to, current, children }: { to?: string; current?: boolean; children: string }) {
  const classes = cn(
    "border-b-2 py-1.5 text-sm",
    current
      ? "border-ink-900 font-semibold text-ink-900"
      : "border-transparent font-medium text-ink-500"
  );

  if (!to) {
    return <span className={cn(classes, "cursor-default")}>{children}</span>;
  }
  return (
    <Link to={to} className={classes}>
      {children}
    </Link>
  );
}

/** Below `sm`, the nav/actions row would overflow — collapse it into a hamburger
 *  toggle instead (matches the mockup's mobile header, id `1c`). */
function MobileMenu({
  links,
  onClose,
  children,
}: {
  links: NavLinkSpec[];
  onClose: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="border-t border-border bg-surface px-7 py-4 sm:hidden">
      <nav className="flex flex-col">
        {links.map((link) =>
          link.to ? (
            <Link
              key={link.label}
              to={link.to}
              onClick={onClose}
              className={cn(
                "border-b border-[#E7E8E4] py-3 text-sm",
                link.current ? "font-semibold text-ink-900" : "font-medium text-ink-500"
              )}
            >
              {link.label}
            </Link>
          ) : (
            <span
              key={link.label}
              className="border-b border-[#E7E8E4] py-3 text-sm font-medium text-ink-500"
            >
              {link.label}
            </span>
          )
        )}
      </nav>
      {children && <div className="flex flex-col gap-2.5 pt-3.5">{children}</div>}
    </div>
  );
}

function UserMenu({
  user,
  profileHref,
  onSignOut,
}: {
  user: SiteHeaderUser;
  profileHref: string;
  onSignOut?: () => void;
}) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setIsOpen(false);
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div
      ref={containerRef}
      className="relative flex flex-none items-center gap-2.5 border-l border-[#E7E8E4] pl-4"
    >
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-expanded={isOpen}
        aria-label={t("nav.userMenu")}
        className="flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      >
        <span className="flex size-8 items-center justify-center bg-ink-900 text-sm font-semibold text-white">
          {user.initials}
        </span>
        <span className="hidden text-sm font-semibold text-ink-900 md:inline">{user.name}</span>
        <ChevronDown className="size-3.5 text-ink-500" aria-hidden="true" />
      </button>

      {isOpen && (
        <div className="absolute top-full right-0 z-10 mt-2 w-55 rounded-lg border border-border bg-surface py-1.5 shadow-elevated">
          <Link
            to={profileHref}
            className="block px-3.5 py-2 text-sm text-text hover:bg-primary-soft"
            onClick={() => setIsOpen(false)}
          >
            {t("nav.myProfile")}
          </Link>
          <div className="my-1.5 h-px bg-[#E7E8E4]" />
          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              onSignOut?.();
            }}
            className="block w-full px-3.5 py-2 text-left text-sm text-error-text hover:bg-primary-soft"
          >
            {t("nav.signOut")}
          </button>
        </div>
      )}
    </div>
  );
}

function HamburgerButton({ isOpen, onClick }: { isOpen: boolean; onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={isOpen ? t("nav.closeMenu") : t("nav.openMenu")}
      aria-expanded={isOpen}
      className="flex size-11 flex-none items-center justify-center text-ink-900 sm:hidden"
    >
      {isOpen ? (
        <X className="size-5" aria-hidden="true" />
      ) : (
        <Menu className="size-5" aria-hidden="true" />
      )}
    </button>
  );
}

const SEARCH_PATH = "/search";

function publicLinks(pathname: string, t: TFunction): NavLinkSpec[] {
  return [
    { label: t("nav.home"), to: "/" },
    { label: t("nav.listings"), to: "/", current: pathname === "/" },
    { label: t("nav.search"), to: SEARCH_PATH, current: pathname === SEARCH_PATH },
    { label: t("nav.about"), to: ABOUT_PATH, current: pathname === ABOUT_PATH },
    { label: t("nav.contact"), to: CONTACT_PATH, current: pathname === CONTACT_PATH },
  ];
}

const adminLinkClass =
  "flex flex-none items-center gap-1.5 rounded-sm bg-ink-900 px-3 py-2 text-sm font-semibold text-white hover:bg-ink-600";

function AdminDashboardLink({ onClick }: { onClick?: () => void }) {
  const { t } = useTranslation();
  return (
    <Link to={ADMIN_HOME_PATH} onClick={onClick} className={adminLinkClass}>
      <LayoutDashboard className="size-4" aria-hidden="true" />
      {t("nav.adminDashboard")}
    </Link>
  );
}

function PublicHeader() {
  const { t } = useTranslation();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const links = publicLinks(useLocation().pathname, t);
  // Sign-in and sign-up both bring the user back to this page.
  const signInPath = useLoginPath();

  return (
    <>
      <div className="mx-auto flex h-[66px] max-w-[1112px] items-center gap-7 px-4 sm:px-7">
        {wordmark}
        <nav className="hidden flex-1 items-center gap-5 sm:flex">
          {links.map((link) =>
            link.to ? (
              <NavItem key={link.label} to={link.to} current={link.current}>
                {link.label}
              </NavItem>
            ) : (
              <NavItem key={link.label}>{link.label}</NavItem>
            )
          )}
        </nav>
        <div className="hidden flex-1 items-center justify-end gap-3 sm:flex">
          <Link
            to={signInPath}
            className="px-1 py-2.5 text-sm font-medium whitespace-nowrap text-ink-600"
          >
            {t("nav.logIn")}
          </Link>
          <Link
            to={signInPath}
            className="rounded-sm border border-brass-600 bg-primary px-4.5 py-3 text-sm font-semibold whitespace-nowrap text-ink-900"
          >
            {t("nav.postProperty")}
          </Link>
        </div>
        <span className="flex-1 sm:hidden" />
        <LanguageSwitcher />
        <HamburgerButton isOpen={isMenuOpen} onClick={() => setIsMenuOpen((open) => !open)} />
      </div>
      {isMenuOpen && (
        <MobileMenu links={links} onClose={() => setIsMenuOpen(false)}>
          <Link
            to={signInPath}
            onClick={() => setIsMenuOpen(false)}
            className="py-2 text-sm font-medium text-ink-600"
          >
            {t("nav.logIn")}
          </Link>
          <Link
            to={signInPath}
            onClick={() => setIsMenuOpen(false)}
            className="rounded-sm border border-brass-600 bg-primary px-4 py-3 text-center text-sm font-semibold text-ink-900"
          >
            {t("nav.postProperty")}
          </Link>
        </MobileMenu>
      )}
    </>
  );
}

const ownerRequestCtaClass =
  "rounded-sm border border-brass-600 bg-primary text-sm font-semibold text-ink-900";

function SeekerHeader({
  user,
  ownerRequestStatus,
  ownerRequestCta,
  showAdminLink,
  onSignOut,
}: {
  user?: SiteHeaderUser | null;
  ownerRequestStatus?: "pending" | null;
  ownerRequestCta?: boolean;
  showAdminLink?: boolean;
  onSignOut?: () => void;
}) {
  const { t } = useTranslation();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const links = publicLinks(useLocation().pathname, t);

  return (
    <>
      <div className="mx-auto flex h-[66px] max-w-[1112px] items-center gap-7 px-4 sm:px-7">
        {wordmark}
        <nav className="hidden flex-1 items-center gap-5 sm:flex">
          {links.map((link) =>
            link.to ? (
              <NavItem key={link.label} to={link.to} current={link.current}>
                {link.label}
              </NavItem>
            ) : (
              <NavItem key={link.label}>{link.label}</NavItem>
            )
          )}
        </nav>
        <span className="flex-1 sm:hidden" />
        {ownerRequestStatus === "pending" && (
          <Badge tone="warning" className="hidden flex-none sm:inline-flex">
            {t("nav.ownerRequestPending")}
          </Badge>
        )}
        {ownerRequestCta && (
          <Link
            to="/owner-request"
            className={cn(
              "hidden flex-none px-4.5 py-3 whitespace-nowrap sm:inline-flex",
              ownerRequestCtaClass
            )}
          >
            {t("nav.becomeOwner")}
          </Link>
        )}
        {user && (
          <div className="hidden sm:block">
            <UserMenu user={user} profileHref="/profile" onSignOut={onSignOut} />
          </div>
        )}
        {showAdminLink && (
          <div className="hidden sm:block">
            <AdminDashboardLink />
          </div>
        )}
        <LanguageSwitcher />
        <HamburgerButton isOpen={isMenuOpen} onClick={() => setIsMenuOpen((open) => !open)} />
      </div>
      {isMenuOpen && (
        <MobileMenu links={links} onClose={() => setIsMenuOpen(false)}>
          {showAdminLink && <AdminDashboardLink onClick={() => setIsMenuOpen(false)} />}
          {ownerRequestStatus === "pending" && (
            <Badge tone="warning">{t("nav.ownerRequestPending")}</Badge>
          )}
          {ownerRequestCta && (
            <Link
              to="/owner-request"
              onClick={() => setIsMenuOpen(false)}
              className={cn("px-4 py-3 text-center", ownerRequestCtaClass)}
            >
              {t("nav.becomeOwner")}
            </Link>
          )}
          {user && (
            <>
              <Link
                to="/profile"
                onClick={() => setIsMenuOpen(false)}
                className="py-2 text-sm text-text"
              >
                {t("nav.myProfile")}
              </Link>
              <button
                type="button"
                onClick={() => {
                  setIsMenuOpen(false);
                  onSignOut?.();
                }}
                className="py-2 text-left text-sm text-error-text"
              >
                {t("nav.signOut")}
              </button>
            </>
          )}
        </MobileMenu>
      )}
    </>
  );
}

const OWNER_LISTINGS_PATH = "/owner/listings";
const ADD_PROPERTY_PATH = "/owner/listings/new";

function ownerLinks(pathname: string, t: TFunction): NavLinkSpec[] {
  return [
    { label: t("nav.listings"), to: "/", current: pathname === "/" },
    { label: t("nav.search"), to: SEARCH_PATH, current: pathname === SEARCH_PATH },
    {
      label: t("nav.myProperties"),
      to: OWNER_LISTINGS_PATH,
      current: pathname === OWNER_LISTINGS_PATH,
    },
    { label: t("nav.about"), to: ABOUT_PATH, current: pathname === ABOUT_PATH },
    { label: t("nav.contact"), to: CONTACT_PATH, current: pathname === CONTACT_PATH },
  ];
}

const addPropertyClass =
  "rounded-sm border border-brass-600 bg-primary px-4 py-3 text-sm font-semibold text-ink-900";

function OwnerHeader({
  user,
  verified,
  onSignOut,
}: {
  user?: SiteHeaderUser | null;
  verified?: boolean;
  onSignOut?: () => void;
}) {
  const { t } = useTranslation();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const links = ownerLinks(useLocation().pathname, t);

  return (
    <>
      <div className="mx-auto flex h-[66px] max-w-[1112px] items-center gap-6 px-4 sm:px-7">
        {wordmark}
        <nav className="hidden flex-1 items-center gap-5 sm:flex">
          {links.map((link) =>
            link.to ? (
              <NavItem key={link.label} to={link.to} current={link.current}>
                {link.label}
              </NavItem>
            ) : (
              <NavItem key={link.label}>{link.label}</NavItem>
            )
          )}
        </nav>
        <span className="flex-1 sm:hidden" />
        {verified && (
          <Badge tone="brass" className="hidden flex-none sm:inline-flex">
            {t("nav.verifiedOwner")}
          </Badge>
        )}
        <Link
          to={ADD_PROPERTY_PATH}
          className={cn("hidden flex-none whitespace-nowrap sm:inline-flex", addPropertyClass)}
        >
          {t("nav.addProperty")}
        </Link>
        {user && (
          <div className="hidden sm:block">
            <UserMenu user={user} profileHref="/profile" onSignOut={onSignOut} />
          </div>
        )}
        <LanguageSwitcher />
        <HamburgerButton isOpen={isMenuOpen} onClick={() => setIsMenuOpen((open) => !open)} />
      </div>
      {isMenuOpen && (
        <MobileMenu links={links} onClose={() => setIsMenuOpen(false)}>
          {verified && <Badge tone="brass">{t("nav.verifiedOwner")}</Badge>}
          <Link
            to={ADD_PROPERTY_PATH}
            onClick={() => setIsMenuOpen(false)}
            className={cn("text-center", addPropertyClass)}
          >
            {t("nav.addProperty")}
          </Link>
          {user && (
            <>
              <Link
                to="/profile"
                onClick={() => setIsMenuOpen(false)}
                className="py-2 text-sm text-text"
              >
                {t("nav.myProfile")}
              </Link>
              <button
                type="button"
                onClick={() => {
                  setIsMenuOpen(false);
                  onSignOut?.();
                }}
                className="py-2 text-left text-sm text-error-text"
              >
                {t("nav.signOut")}
              </button>
            </>
          )}
        </MobileMenu>
      )}
    </>
  );
}

function adminNavClasses(current: boolean) {
  return cn(
    "flex items-center gap-1 px-3.5 py-2 text-sm",
    current ? "bg-paper-50 font-semibold text-ink-900" : "text-[#DDE2E9] hover:text-white"
  );
}

function AdminHeader({
  adminEmail,
  pendingRequestCount,
  onSignOut,
}: {
  adminEmail?: string;
  pendingRequestCount?: number;
  onSignOut?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex h-13 items-center gap-3 px-4 sm:gap-5.5 sm:px-5.5">
      <span className="flex flex-none items-baseline gap-1.5">
        <span className="text-[15px] font-extrabold tracking-tight text-white">MY HOUSE</span>
        <span className="text-[11px] font-semibold tracking-[.06em] text-primary">
          {t("brand.admin")}
        </span>
      </span>
      <nav className="hidden flex-1 items-center gap-0.5 sm:flex">
        <NavLink to="/admin/owner-requests" className={({ isActive }) => adminNavClasses(isActive)}>
          {t("nav.admin.ownerRequests")}
          {Boolean(pendingRequestCount) && (
            <span className="bg-warning-soft px-1.5 py-0.5 text-xs font-bold text-warning-text">
              {pendingRequestCount}
            </span>
          )}
        </NavLink>
        <NavLink to="/admin/users" className={({ isActive }) => adminNavClasses(isActive)}>
          {t("nav.admin.users")}
        </NavLink>
        <NavLink to="/admin/listings" className={({ isActive }) => adminNavClasses(isActive)}>
          {t("nav.admin.properties")}
        </NavLink>
      </nav>
      <span className="flex-1 sm:hidden" />
      <span className="hidden min-w-0 truncate text-sm text-[#8E9AAC] md:inline">{adminEmail}</span>
      <LanguageSwitcher tone="dark" />
      <button
        type="button"
        onClick={onSignOut}
        className="flex-none text-sm whitespace-nowrap text-[#DDE2E9] hover:text-white"
      >
        {t("nav.signOut")}
      </button>
    </div>
  );
}

function SiteHeader({
  role,
  user,
  ownerRequestStatus,
  ownerRequestCta,
  verified,
  showAdminLink,
  adminEmail,
  pendingRequestCount,
  onSignOut,
}: SiteHeaderProps) {
  if (role === "admin") {
    return (
      <header className="bg-ink-900">
        <AdminHeader
          adminEmail={adminEmail}
          pendingRequestCount={pendingRequestCount}
          onSignOut={onSignOut}
        />
      </header>
    );
  }

  return (
    <header className="border-b border-border bg-surface">
      {role === "public" && <PublicHeader />}
      {role === "seeker" && (
        <SeekerHeader
          user={user}
          ownerRequestStatus={ownerRequestStatus}
          ownerRequestCta={ownerRequestCta}
          showAdminLink={showAdminLink}
          onSignOut={onSignOut}
        />
      )}
      {role === "owner" && <OwnerHeader user={user} verified={verified} onSignOut={onSignOut} />}
    </header>
  );
}

export { SiteHeader };
export type { SiteHeaderProps, SiteHeaderRole, SiteHeaderUser };
