import { useState } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { Download, EllipsisVertical, Share, SquarePlus } from "lucide-react";
import { Badge, buttonClasses, LanguageSwitcher, Modal } from "../../shared/components";
import type { SiteHeaderUser } from "../../shared/components";
import { useFooterColumns } from "../../shared/hooks/useFooterColumns";
import { useInstallPrompt } from "../../shared/hooks/useInstallPrompt";
import { useLoginPath } from "../../shared/hooks/useLoginPath";
import { cn } from "../../shared/utils/cn";
import { COMPANY_INFO } from "../../shared/utils/companyInfo";
import { BECOME_OWNER_PATH, OWNER_REQUEST_PATH } from "../../shared/utils/siteLinks";
import { PROFILE_PATH } from "./mobileNav";

interface AccountSheetProps {
  isOpen: boolean;
  onClose: () => void;
  user: SiteHeaderUser | null;
  isOwner: boolean;
  isAdmin: boolean;
  isOwnerRequestPending: boolean;
  showOwnerRequestCta: boolean;
  onSignOut: () => void;
}

const ROW_CLASS =
  "flex min-h-11 w-full items-center text-left text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus";

const HEADING_CLASS = "text-sm font-semibold text-ink-500";

/** The Account tab's panel: the session, the language and the links of the site footer. */
export function AccountSheet({
  isOpen,
  onClose,
  user,
  isOwner,
  isAdmin,
  isOwnerRequestPending,
  showOwnerRequestCta,
  onSignOut,
}: AccountSheetProps) {
  const { t } = useTranslation();
  const signInPath = useLoginPath();
  const footerColumns = useFooterColumns();
  const { mode: installMode, install } = useInstallPrompt();
  const [isStepsOpen, setIsStepsOpen] = useState(false);
  const isIos = installMode === "ios";

  function handleInstall() {
    if (installMode === "prompt") return install();
    onClose();
    setIsStepsOpen(true);
  }

  return (
    <>
      <Modal isOpen={isOpen} onClose={onClose} title={t("nav.tabs.account")} placement="bottom">
        <div className="flex flex-col divide-y divide-border text-ink-900">
          <section className="flex flex-col items-start pb-3">
            {installMode && (
              <button
                type="button"
                onClick={handleInstall}
                className={cn(buttonClasses("secondary"), "mb-3 w-full")}
              >
                <Download className="size-5" aria-hidden="true" />
                {t("pwa.install.action")}
              </button>
            )}
            {user ? (
              <>
                <p className="selectable mb-2 flex items-center gap-3 font-semibold">
                  <span className="flex size-10 flex-none items-center justify-center rounded-sm bg-ink-900 text-sm text-white">
                    {user.initials}
                  </span>
                  {user.name}
                </p>
                {isOwnerRequestPending && (
                  <Badge tone="warning">{t("nav.ownerRequestPending")}</Badge>
                )}
                {showOwnerRequestCta && (
                  <Link to={OWNER_REQUEST_PATH} className={ROW_CLASS}>
                    {t("nav.becomeOwner")}
                  </Link>
                )}
                <Link to={PROFILE_PATH} className={ROW_CLASS}>
                  {t("nav.myProfile")}
                </Link>
                {isAdmin && (
                  <Link to="/admin" className={ROW_CLASS}>
                    {t("nav.adminDashboard")}
                  </Link>
                )}
              </>
            ) : (
              <Link to={signInPath} className={cn(buttonClasses(), "mb-2 w-full")}>
                {t("nav.logIn")}
              </Link>
            )}
            <div className="flex w-full items-center justify-between">
              <span className="text-base">{t("language.menuLabel")}</span>
              <LanguageSwitcher />
            </div>
          </section>

          {footerColumns.map((column) => (
            <section key={column.heading} className="py-3">
              <h3 className={HEADING_CLASS}>{column.heading}</h3>
              <ul className="grid grid-cols-2 gap-x-4">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link to={link.to} className={ROW_CLASS}>
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}

          <section className="flex flex-col py-3">
            {!isOwner && (
              <Link to={BECOME_OWNER_PATH} className={ROW_CLASS}>
                {t("footer.ownerGuide")}
              </Link>
            )}
            <a href={`mailto:${COMPANY_INFO.email}`} className={cn(ROW_CLASS, "selectable")}>
              {COMPANY_INFO.email}
            </a>
            <a href={COMPANY_INFO.phoneHref} className={cn(ROW_CLASS, "selectable")}>
              {COMPANY_INFO.phoneDisplay}
            </a>
          </section>

          {user && (
            <section className="pt-3">
              <button
                type="button"
                onClick={onSignOut}
                className={cn(ROW_CLASS, "text-error-text")}
              >
                {t("nav.signOut")}
              </button>
            </section>
          )}
        </div>
      </Modal>
      <Modal
        isOpen={isStepsOpen}
        onClose={() => setIsStepsOpen(false)}
        title={t("pwa.install.iosTitle")}
        size="sm"
      >
        <ol className="flex list-decimal flex-col gap-3 pl-5 text-base text-ink-900">
          <li>
            {t(isIos ? "pwa.install.iosStep1" : "pwa.install.menuStep1")}{" "}
            {isIos ? (
              <Share className="inline size-4 align-text-bottom" aria-hidden="true" />
            ) : (
              <EllipsisVertical className="inline size-4 align-text-bottom" aria-hidden="true" />
            )}
          </li>
          <li>
            {t(isIos ? "pwa.install.iosStep2" : "pwa.install.menuStep2")}{" "}
            <SquarePlus className="inline size-4 align-text-bottom" aria-hidden="true" />
          </li>
          <li>{t(isIos ? "pwa.install.iosStep3" : "pwa.install.menuStep3")}</li>
        </ol>
      </Modal>
    </>
  );
}
