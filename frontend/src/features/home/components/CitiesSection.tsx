import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { cn } from "../../../shared/utils/cn";
import { searchPath } from "../../../shared/utils/searchPath";
import { FEATURED_CITIES } from "../../../shared/utils/siteLinks";
import douala from "../assets/douala.webp";
import kribi from "../assets/kribi.webp";
import yaounde from "../assets/yaounde.webp";
import { SectionHeading } from "./SectionHeading";

type CityName = (typeof FEATURED_CITIES)[number]["name"];

const CITY_VISUALS = {
  Douala: { photo: douala, textKey: "douala" },
  Yaoundé: { photo: yaounde, textKey: "yaounde" },
  Kribi: { photo: kribi, textKey: "kribi" },
} as const satisfies Record<CityName, { photo: string; textKey: string }>;

/** Douala and Yaoundé photos are CC BY-SA, which requires this credit. Kribi's is CC0. */
const CC_BY_SA_URL = "https://creativecommons.org/licenses/by-sa/4.0/";
const PHOTO_CREDITS = [
  {
    city: "Douala",
    author: "J.NicolasKondaYansa",
    url: "https://commons.wikimedia.org/wiki/File:Douala-Vue_a%C3%A9rienne_(28).jpg",
  },
  {
    city: "Yaoundé",
    author: "lexy_tchuileu, Gtankam",
    url: "https://commons.wikimedia.org/wiki/File:Eloumden_hill.jpg",
  },
] as const;

const CREDIT_LINK_CLASS = "underline hover:text-ink-900";

function CitiesSection() {
  const { t } = useTranslation("home");

  return (
    <section
      aria-labelledby="home-cities"
      className="mx-auto max-w-[1112px] px-4 pt-16 sm:px-7 lg:pt-24"
    >
      <SectionHeading id="home-cities" title={t("cities.title")} text={t("cities.text")} />
      <ul className="mh-reveal grid gap-4 md:grid-cols-2 md:grid-rows-2">
        {FEATURED_CITIES.map(({ name, neighborhoods }, index) => {
          const { photo, textKey } = CITY_VISUALS[name];
          return (
            <li
              key={name}
              className={cn(
                "group relative isolate flex min-h-60 flex-col justify-end overflow-hidden rounded-lg bg-ink-900 p-5 sm:p-6",
                index === 0 && "md:row-span-2 md:min-h-[31rem]"
              )}
            >
              <img
                src={photo}
                alt=""
                loading="lazy"
                className="absolute inset-0 -z-20 size-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
              />
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 -z-10 h-3/4 bg-linear-to-t from-ink-900/95 via-ink-900/60 to-transparent"
              />
              <h3 className="text-[26px] leading-tight font-extrabold text-white font-stretch-[112%]">
                {/* This link fills the whole tile; the neighborhood links stay clickable above it. */}
                <Link
                  to={searchPath({ city: name })}
                  aria-label={t("cities.see", { city: name })}
                  className="after:absolute after:inset-0 focus-visible:outline-none after:rounded-lg focus-visible:after:ring-4 focus-visible:after:ring-primary focus-visible:after:ring-inset"
                >
                  {name}
                </Link>
              </h3>
              <p className="mt-1 text-[15px] text-[#E4E8EE]">{t(`cities.${textKey}`)}</p>
              <ul className="mt-4 flex flex-wrap gap-2">
                {neighborhoods.map((neighborhood) => (
                  <li key={neighborhood}>
                    <Link
                      to={searchPath({ city: name, neighborhood })}
                      className="relative flex min-h-9 items-center rounded-sm border border-white/50 bg-ink-900/50 px-3 text-base font-medium text-white transition-colors hover:border-white hover:bg-white hover:text-ink-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      {neighborhood}
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-sm text-ink-500">
        {t("cities.credits")}{" "}
        {PHOTO_CREDITS.map((credit) => (
          <span key={credit.city}>
            {credit.city},{" "}
            <a href={credit.url} target="_blank" rel="noreferrer" className={CREDIT_LINK_CLASS}>
              {credit.author}
            </a>
            {" · "}
          </span>
        ))}
        <a href={CC_BY_SA_URL} target="_blank" rel="noreferrer" className={CREDIT_LINK_CLASS}>
          CC BY-SA 4.0
        </a>
      </p>
    </section>
  );
}

export { CitiesSection };
