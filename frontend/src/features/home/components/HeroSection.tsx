import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { buttonClasses } from "../../../shared/components";
import { cn } from "../../../shared/utils/cn";
import { LISTINGS_PATH } from "../../../shared/utils/searchPath";
import heroLarge from "../assets/hero-1600.webp";
import heroSmall from "../assets/hero-900.webp";

const TICK_CLASS = "h-4 w-0.5 flex-none bg-white";

/** A dimension line drawn over the photo, as on an architect's plan. */
function HomeMeasure({ label }: { label: string }) {
  return (
    <div
      aria-hidden="true"
      className="absolute inset-x-[8%] bottom-[16%] flex animate-mh-measure items-center text-white lg:bottom-[24%]"
    >
      <span className={TICK_CLASS} />
      <span className="h-0.5 flex-1 bg-white" />
      <span className="bg-ink-900 px-3.5 py-1.5 text-[15px] font-bold whitespace-nowrap lg:text-[18px]">
        {label}
      </span>
      <span className="h-0.5 flex-1 bg-white" />
      <span className={TICK_CLASS} />
    </div>
  );
}

function HeroSection() {
  const { t } = useTranslation("home");

  return (
    <section aria-labelledby="home-title" className="relative">
      <div className="mx-auto max-w-[1112px] px-4 pt-9 pb-7 sm:px-7 lg:flex lg:min-h-[35rem] lg:items-center lg:py-12">
        <div className="lg:w-[44%]">
          <h1
            id="home-title"
            className="text-[clamp(2rem,4.7vw,3.35rem)] leading-[1.06] font-extrabold tracking-[-.02em] text-balance text-ink-900 font-stretch-[114%]"
          >
            {t("hero.title")}
          </h1>
          <p className="mt-5 max-w-[46ch] text-[17px] leading-relaxed text-ink-500">
            {t("hero.text")}
          </p>
          <Link
            to={LISTINGS_PATH}
            className={cn(buttonClasses(), "mt-7 min-h-12 px-7 text-[16px]")}
          >
            {t("hero.cta")}
          </Link>
        </div>
      </div>

      <div className="relative aspect-3/2 max-h-[26rem] w-full overflow-hidden bg-primary-soft lg:absolute lg:inset-y-0 lg:right-0 lg:aspect-auto lg:max-h-none lg:w-[50%]">
        <img
          src={heroLarge}
          srcSet={`${heroSmall} 900w, ${heroLarge} 1600w`}
          sizes="(min-width: 64rem) 50vw, 100vw"
          alt={t("hero.photoAlt")}
          fetchPriority="high"
          className="size-full object-cover"
        />
        <HomeMeasure label={t("hero.measure")} />
      </div>
    </section>
  );
}

export { HeroSection };
