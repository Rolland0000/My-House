import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { Mail, MapPin, Phone } from "lucide-react";
import { COMPANY_INFO } from "../utils/companyInfo";
import { cn } from "../utils/cn";
import { PRICE_CURRENCY } from "../utils/format";
import { LISTINGS_PATH, searchPath } from "../utils/searchPath";
import {
  ABOUT_PATH,
  ADD_PROPERTY_PATH,
  CONTACT_PATH,
  FEATURED_CITIES,
  FEATURED_TYPES,
  OWNER_LISTINGS_PATH,
  OWNER_REQUEST_PATH,
  OWNER_REQUEST_STATUS_PATH,
} from "../utils/siteLinks";

type SiteFooterVariant = "public" | "none";

interface SiteFooterProps {
  variant?: SiteFooterVariant;
  /** Shows the owner's own pages instead of the request links. */
  isOwner?: boolean;
}

interface FooterColumn {
  heading: string;
  links: { label: string; to: string }[];
}

function useFooterColumns(isOwner: boolean): FooterColumn[] {
  const { t } = useTranslation(["common", "listings"]);
  return [
    {
      heading: t("footer.rent"),
      links: [
        { label: t("nav.allListings"), to: LISTINGS_PATH },
        ...FEATURED_TYPES.map((type) => ({
          label: t(`listings:type.${type}`),
          to: searchPath({ type }),
        })),
      ],
    },
    {
      heading: t("footer.cities"),
      links: FEATURED_CITIES.map(({ name }) => ({
        label: t("footer.rentIn", { city: name }),
        to: searchPath({ city: name }),
      })),
    },
    {
      heading: t("footer.owners"),
      links: isOwner
        ? [
            { label: t("nav.myProperties"), to: OWNER_LISTINGS_PATH },
            { label: t("nav.addProperty"), to: ADD_PROPERTY_PATH },
          ]
        : [
            { label: t("footer.becomeVerifiedOwner"), to: OWNER_REQUEST_PATH },
            { label: t("nav.followRequest"), to: OWNER_REQUEST_STATUS_PATH },
          ],
    },
    {
      heading: t("footer.company"),
      links: [
        { label: t("nav.about"), to: ABOUT_PATH },
        { label: t("nav.contact"), to: CONTACT_PATH },
        { label: t("footer.reportListing"), to: CONTACT_PATH },
      ],
    },
  ];
}

const COPYRIGHT_YEAR = 2026;

const LINK_CLASS =
  "inline-flex min-h-9 items-center text-base text-[#DDE2E9] decoration-primary decoration-2 underline-offset-4 " +
  "hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

function SiteFooter({ variant = "public", isOwner = false }: SiteFooterProps) {
  const { t } = useTranslation(["common", "contact"]);
  const columns = useFooterColumns(isOwner);
  if (variant === "none") return null;

  return (
    <footer className="bg-ink-900">
      <div className="mx-auto max-w-[1112px] px-4 pt-14 pb-8 sm:px-7">
        <div className="grid gap-12 lg:grid-cols-[17rem_1fr] lg:gap-16">
          <div>
            <Link to="/" className="inline-flex items-baseline gap-2">
              <span className="text-[26px] leading-none font-extrabold tracking-tight text-white font-stretch-[118%]">
                MY HOUSE
              </span>
              <span className="size-2 bg-primary" aria-hidden="true" />
            </Link>
            <p className="mt-4 text-base text-[#B8C0CE]">{t("footer.tagline")}</p>
            <address className="mt-5 flex flex-col items-start not-italic">
              <a href={`mailto:${COMPANY_INFO.email}`} className={cn(LINK_CLASS, "gap-2.5")}>
                <Mail className="size-4 text-primary" aria-hidden="true" />
                {COMPANY_INFO.email}
              </a>
              <a href={COMPANY_INFO.phoneHref} className={cn(LINK_CLASS, "gap-2.5")}>
                <Phone className="size-4 text-primary" aria-hidden="true" />
                {COMPANY_INFO.phoneDisplay}
              </a>
              <span className="inline-flex min-h-9 items-center gap-2.5 text-base text-[#DDE2E9]">
                <MapPin className="size-4 text-primary" aria-hidden="true" />
                {t("contact:page.locationValue")}
              </span>
            </address>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-9 sm:grid-cols-4">
            {columns.map((column) => (
              <div key={column.heading}>
                <p className="mb-2 text-base font-bold text-white">{column.heading}</p>
                <ul>
                  {column.links.map((link) => (
                    <li key={link.label}>
                      <Link to={link.to} className={LINK_CLASS}>
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-12 flex flex-wrap justify-between gap-x-8 gap-y-2 border-t border-white/15 pt-6 text-sm text-[#9BA6B7]">
          <p>{t("footer.copyright", { year: COPYRIGHT_YEAR, currency: PRICE_CURRENCY })}</p>
          {/* Plain text: these two pages don't exist yet. */}
          <p className="flex gap-5">
            <span>{t("footer.legalNotice")}</span>
            <span>{t("footer.termsOfUse")}</span>
          </p>
        </div>
      </div>
    </footer>
  );
}

export { SiteFooter };
export type { SiteFooterProps, SiteFooterVariant };
