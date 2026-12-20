import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { Camera, Handshake, Sparkles, Truck } from "lucide-react";
import { buttonClasses } from "../../../shared/components";
import { CONTACT_PATH, UPCOMING_SERVICES } from "../../../shared/utils/siteLinks";
import hotel from "../assets/hotel.webp";
import sale from "../assets/sale.webp";
import { SectionHeading } from "./SectionHeading";

const OFFERS = [
  { key: "sale", photo: sale },
  { key: "hotels", photo: hotel },
] as const;

const SERVICE_ICONS = {
  moving: Truck,
  cleaning: Sparkles,
  photography: Camera,
  agents: Handshake,
} as const satisfies Record<(typeof UPCOMING_SERVICES)[number], unknown>;

function UpcomingSection() {
  const { t } = useTranslation(["home", "common"]);

  return (
    <section
      aria-labelledby="home-soon"
      className="mx-auto max-w-[1112px] px-4 py-16 sm:px-7 lg:py-24"
    >
      <SectionHeading id="home-soon" title={t("soon.title")} text={t("soon.text")} />
      <ul className="mh-reveal grid gap-x-5 gap-y-8 md:grid-cols-2">
        {OFFERS.map(({ key, photo }) => (
          <li key={key} className="group">
            <div className="relative aspect-16/9 overflow-hidden rounded-lg bg-primary-soft">
              <img
                src={photo}
                alt=""
                loading="lazy"
                className="size-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
              />
              <span className="absolute top-3 left-3 rounded-sm bg-laterite-600 px-3 py-1.5 text-base font-semibold text-white">
                {t("common:upcoming.badge")}
              </span>
            </div>
            <h3 className="mt-4 text-[19px] font-bold text-ink-900">{t(`soon.${key}.title`)}</h3>
            <p className="mt-1 text-[15px] text-ink-500">{t(`soon.${key}.text`)}</p>
          </li>
        ))}
      </ul>

      <div className="mt-12 border-t border-border pt-8">
        <h3 className="text-[19px] font-bold text-ink-900">{t("soon.services")}</h3>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-8 gap-y-6">
          <ul className="flex flex-wrap gap-x-8 gap-y-4">
            {UPCOMING_SERVICES.map((service) => {
              const Icon = SERVICE_ICONS[service];
              return (
                <li
                  key={service}
                  className="flex items-center gap-2.5 text-[15px] font-medium text-ink-900"
                >
                  <Icon className="size-5 text-laterite-600" strokeWidth={1.7} aria-hidden="true" />
                  {t(`common:upcoming.${service}`)}
                </li>
              );
            })}
          </ul>
          <Link to={CONTACT_PATH} className={buttonClasses("secondary")}>
            {t("soon.contact")}
          </Link>
        </div>
      </div>
    </section>
  );
}

export { UpcomingSection };
