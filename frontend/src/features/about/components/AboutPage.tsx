import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { MessageSquareText, Search, ShieldCheck } from "lucide-react";
import { Card, buttonClasses } from "../../../shared/components";
import { cn } from "../../../shared/utils/cn";

const STEPS = [
  { icon: Search, step: "search" },
  { icon: MessageSquareText, step: "contact" },
  { icon: ShieldCheck, step: "visit" },
] as const;

function AboutPage() {
  const { t } = useTranslation("about");
  return (
    <div className="mx-auto w-full max-w-[1112px] px-4 py-10 sm:px-7">
      <header className="mb-10 max-w-2xl">
        <h1 className="text-3xl font-bold text-ink-900">{t("title")}</h1>
        <p className="mt-3 text-lg text-text">{t("intro")}</p>
      </header>

      <section aria-labelledby="mission" className="mb-10 max-w-2xl">
        <h2 id="mission" className="mb-2 text-xl font-semibold text-ink-900">
          {t("mission.title")}
        </h2>
        <p className="text-text">{t("mission.text")}</p>
      </section>

      <section aria-labelledby="how-it-works" className="mb-10">
        <h2 id="how-it-works" className="mb-4 text-xl font-semibold text-ink-900">
          {t("howItWorks.title")}
        </h2>
        <ol className="grid gap-4 md:grid-cols-3">
          {STEPS.map(({ icon: Icon, step }, index) => (
            <li key={step}>
              <Card className="h-full">
                <div className="mb-3 flex items-center gap-3">
                  <span className="flex size-8 items-center justify-center bg-ink-900 text-sm font-semibold text-white">
                    {index + 1}
                  </span>
                  <Icon className="size-5 text-ink-500" aria-hidden="true" />
                </div>
                <h3 className="font-semibold text-ink-900">{t(`howItWorks.${step}.title`)}</h3>
                <p className="mt-1 text-sm text-text-muted">{t(`howItWorks.${step}.text`)}</p>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="owners" className="mb-10 max-w-2xl">
        <h2 id="owners" className="mb-2 text-xl font-semibold text-ink-900">
          {t("owners.title")}
        </h2>
        <p className="text-text">{t("owners.text")}</p>
      </section>

      <section aria-labelledby="safety" className="mb-10 max-w-2xl">
        <h2 id="safety" className="mb-2 text-xl font-semibold text-ink-900">
          {t("safety.title")}
        </h2>
        <p className="text-text">{t("safety.text")}</p>
      </section>

      <div className="flex flex-wrap gap-3">
        <Link to="/search" className={cn(buttonClasses())}>
          {t("browseListings")}
        </Link>
        <Link to="/contact" className={cn(buttonClasses("secondary"))}>
          {t("contactUs")}
        </Link>
      </div>
    </div>
  );
}

export { AboutPage };
