import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { PRICE_CURRENCY } from "../utils/format";

type SiteFooterVariant = "public" | "none";

interface SiteFooterProps {
  variant?: SiteFooterVariant;
}

interface FooterLink {
  label: string;
  /** Left out while the page doesn't exist: the label then renders as plain text, never a dead link. */
  to?: string;
}

function footerColumns(t: TFunction): { heading: string; links: FooterLink[] }[] {
  return [
    {
      heading: t("footer.explore"),
      links: [
        { label: t("nav.home"), to: "/" },
        { label: t("nav.listings"), to: "/" },
        { label: t("nav.search"), to: "/search" },
      ],
    },
    {
      heading: t("footer.company"),
      links: [
        { label: t("nav.about"), to: "/about" },
        { label: t("nav.contact"), to: "/contact" },
      ],
    },
    {
      heading: t("footer.owners"),
      links: [
        { label: t("nav.postProperty"), to: "/owner/listings/new" },
        { label: t("footer.becomeVerifiedOwner"), to: "/owner-request" },
      ],
    },
    {
      heading: t("footer.legal"),
      links: [
        { label: t("footer.legalNotice") },
        { label: t("footer.termsOfUse") },
        { label: t("footer.reportListing") },
      ],
    },
  ];
}

const COPYRIGHT_YEAR = 2026;

const FOOTER_LINK_CLASS = "text-sm font-medium text-[#DDE2E9]";

function SiteFooter({ variant = "public" }: SiteFooterProps) {
  const { t } = useTranslation();
  if (variant === "none") return null;

  return (
    <footer className="bg-ink-900 px-7 pt-9 pb-7">
      <div className="mx-auto flex max-w-[1112px] flex-col gap-7">
        <div className="flex flex-wrap items-start justify-between gap-12">
          <div className="max-w-[280px]">
            <div className="mb-2 flex items-baseline gap-1.5">
              <span className="text-base font-extrabold tracking-tight text-white">MY HOUSE</span>
              <span className="size-[5px] bg-primary" aria-hidden="true" />
            </div>
            <p className="text-sm text-[#B8C0CE]">{t("footer.tagline")}</p>
          </div>

          <div className="flex flex-wrap gap-12">
            {footerColumns(t).map((column) => (
              <div key={column.heading}>
                <p className="mb-3 text-xs font-semibold text-white">{column.heading}</p>
                <div className="flex flex-col gap-2">
                  {column.links.map((link) =>
                    link.to ? (
                      <Link
                        key={link.label}
                        to={link.to}
                        className={`${FOOTER_LINK_CLASS} hover:text-white hover:underline`}
                      >
                        {link.label}
                      </Link>
                    ) : (
                      <span key={link.label} className={FOOTER_LINK_CLASS}>
                        {link.label}
                      </span>
                    )
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="h-px bg-white/10" />
        <p className="text-xs text-[#8E9AAC]">
          {t("footer.copyright", { year: COPYRIGHT_YEAR, currency: PRICE_CURRENCY })}
        </p>
      </div>
    </footer>
  );
}

export { SiteFooter };
export type { SiteFooterProps, SiteFooterVariant };
