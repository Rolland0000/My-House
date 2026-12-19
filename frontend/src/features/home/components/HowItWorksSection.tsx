import { useId, useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../../../shared/utils/cn";
import { SectionHeading } from "./SectionHeading";

const AUDIENCES = ["renter", "owner"] as const;
type Audience = (typeof AUDIENCES)[number];

function HowItWorksSection() {
  const { t } = useTranslation("home");
  const [audience, setAudience] = useState<Audience>("renter");
  const tabRefs = useRef<Partial<Record<Audience, HTMLButtonElement | null>>>({});
  const baseId = useId();

  const steps: Record<Audience, { title: string; text: string }[]> = {
    renter: [
      { title: t("how.renter.search.title"), text: t("how.renter.search.text") },
      { title: t("how.renter.call.title"), text: t("how.renter.call.text") },
      { title: t("how.renter.visit.title"), text: t("how.renter.visit.text") },
    ],
    owner: [
      { title: t("how.owner.apply.title"), text: t("how.owner.apply.text") },
      { title: t("how.owner.review.title"), text: t("how.owner.review.text") },
      { title: t("how.owner.publish.title"), text: t("how.owner.publish.text") },
    ],
  };

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    // With two tabs, both arrows go to the other one.
    const next = audience === "renter" ? "owner" : "renter";
    setAudience(next);
    tabRefs.current[next]?.focus();
  }

  return (
    <section
      aria-labelledby="home-how"
      className="mt-16 border-y border-border bg-surface lg:mt-24"
    >
      <div className="mx-auto max-w-[1112px] px-4 py-14 sm:px-7 lg:py-20">
        <SectionHeading
          id="home-how"
          title={t("how.title")}
          action={
            <div
              role="tablist"
              aria-label={t("how.audience")}
              onKeyDown={handleKeyDown}
              className="flex w-full rounded-sm bg-primary-soft p-1 sm:w-auto"
            >
              {AUDIENCES.map((value) => (
                <button
                  key={value}
                  ref={(element) => {
                    tabRefs.current[value] = element;
                  }}
                  type="button"
                  role="tab"
                  id={`${baseId}-${value}`}
                  aria-selected={audience === value}
                  aria-controls={`${baseId}-panel`}
                  tabIndex={audience === value ? 0 : -1}
                  onClick={() => setAudience(value)}
                  className={cn(
                    "min-h-11 flex-1 rounded-sm px-4 py-2 text-base font-semibold transition-colors sm:flex-none",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus",
                    audience === value ? "bg-ink-900 text-white" : "text-ink-600 hover:text-ink-900"
                  )}
                >
                  {t(`how.${value}.tab`)}
                </button>
              ))}
            </div>
          }
        />
        <div role="tabpanel" id={`${baseId}-panel`} aria-labelledby={`${baseId}-${audience}`}>
          <ol key={audience} className="grid animate-mh-panel gap-8 md:grid-cols-3 md:gap-0">
            {steps[audience].map((step, index) => (
              <li
                key={step.title}
                className="relative border-l border-border-strong pl-5 md:border-l-0 md:pr-8 md:pl-0"
              >
                {/* Line and tick above each step; hidden on mobile. */}
                <span aria-hidden="true" className="mb-5 hidden h-3 items-center md:flex">
                  <span className="h-3 w-0.5 bg-primary" />
                  <span className="absolute right-0 left-0 h-px bg-border-strong" />
                </span>
                <h3 className="text-[19px] font-bold text-ink-900">
                  <span className="mr-2 text-brass-600">{index + 1}.</span>
                  {step.title}
                </h3>
                <p className="mt-2 max-w-[38ch] text-[15px] leading-relaxed text-ink-500">
                  {step.text}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

export { HowItWorksSection };
