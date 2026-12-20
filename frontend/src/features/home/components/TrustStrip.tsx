import { useTranslation } from "react-i18next";
import { BadgeCheck, Images, PhoneCall } from "lucide-react";

const COMMITMENTS = [
  { key: "owners", icon: BadgeCheck },
  { key: "direct", icon: PhoneCall },
  { key: "clear", icon: Images },
] as const;

function TrustStrip() {
  const { t } = useTranslation("home");
  return (
    <section
      aria-label={t("trust.label")}
      className="mx-auto max-w-[1112px] px-4 pt-12 sm:px-7 lg:pt-14"
    >
      <ul className="grid gap-x-10 gap-y-6 md:grid-cols-3">
        {COMMITMENTS.map(({ key, icon: Icon }) => (
          <li key={key} className="flex gap-4">
            <Icon
              className="mt-0.5 size-7 flex-none text-brass-600"
              strokeWidth={1.6}
              aria-hidden="true"
            />
            <div>
              <h2 className="text-[16px] font-bold text-ink-900">{t(`trust.${key}.title`)}</h2>
              <p className="mt-1 text-[15px] leading-relaxed text-ink-500">
                {t(`trust.${key}.text`)}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export { TrustStrip };
