import { useTranslation } from "react-i18next";
import { LISTINGS_PATH, searchPath } from "../utils/searchPath";
import { ABOUT_PATH, CONTACT_PATH, FEATURED_CITIES, FEATURED_TYPES } from "../utils/siteLinks";

interface FooterColumn {
  heading: string;
  links: { label: string; to: string }[];
}

/** The link columns of the site footer, also listed in the mobile Account panel. */
export function useFooterColumns(): FooterColumn[] {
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
      heading: t("footer.company"),
      links: [
        { label: t("nav.about"), to: ABOUT_PATH },
        { label: t("nav.contact"), to: CONTACT_PATH },
        { label: t("footer.reportListing"), to: CONTACT_PATH },
      ],
    },
  ];
}
