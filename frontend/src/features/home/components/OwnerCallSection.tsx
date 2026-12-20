import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { buttonClasses } from "../../../shared/components";
import { cn } from "../../../shared/utils/cn";
import { ADD_PROPERTY_PATH, OWNER_REQUEST_PATH } from "../../../shared/utils/siteLinks";
import { useAuth } from "../../auth";
import keys from "../assets/keys.webp";

function OwnerCallSection() {
  const { t } = useTranslation("home");
  const { sessionRole } = useAuth();

  return (
    <section
      aria-labelledby="home-owner"
      className="grid bg-laterite-600 text-white md:min-h-96 md:grid-cols-2"
    >
      <div className="flex flex-col items-start justify-center px-4 py-14 sm:px-7 md:justify-self-end md:pr-12 lg:w-[34.75rem]">
        <h2
          id="home-owner"
          className="text-[clamp(1.75rem,3.8vw,2.5rem)] leading-[1.1] font-extrabold tracking-tight text-balance font-stretch-[114%]"
        >
          {t("owner.title")}
        </h2>
        <p className="mt-4 max-w-[42ch] text-[17px] leading-relaxed">{t("owner.text")}</p>
        {/* Visitors who aren't signed in go through the sign-in page first. */}
        <Link
          to={sessionRole === "owner" ? ADD_PROPERTY_PATH : OWNER_REQUEST_PATH}
          className={cn(
            buttonClasses("secondary"),
            "mt-8 min-h-12 border-white px-7 text-[16px] text-ink-900"
          )}
        >
          {t("owner.cta")}
        </Link>
      </div>
      <img
        src={keys}
        alt={t("owner.photoAlt")}
        loading="lazy"
        className="h-64 w-full object-cover md:h-full"
      />
    </section>
  );
}

export { OwnerCallSection };
