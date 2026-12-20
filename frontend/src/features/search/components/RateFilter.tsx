import { useId } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../../../shared/utils/cn";
import { PRICE_RATES, type PriceRate } from "../searchCriteria";

const RATE_OPTIONS = ["all", ...PRICE_RATES] as const;
type RateOption = (typeof RATE_OPTIONS)[number];

interface RateFilterProps {
  rate: PriceRate | null;
  onChange: (rate: PriceRate | null) => void;
}

/** Monthly rents and nightly prices can't share a range, so the price filter waits for one of them. */
function RateFilter({ rate, onChange }: RateFilterProps) {
  const { t } = useTranslation("search");
  const name = useId();
  const selected: RateOption = rate ?? "all";

  return (
    <fieldset>
      <legend className="mb-3 text-sm font-semibold text-text">{t("rate.legend")}</legend>
      <div className="grid grid-cols-3 rounded-sm border border-border text-xs font-semibold">
        {RATE_OPTIONS.map((option) => (
          <label
            key={option}
            className={cn(
              "flex cursor-pointer items-center justify-center px-2 py-2 text-center text-ink-500 first:rounded-l-sm last:rounded-r-sm has-focus-visible:ring-2 has-focus-visible:ring-focus",
              selected === option && "bg-ink-900 text-white"
            )}
          >
            {/* sr-only keeps the radio focusable and announced. */}
            <input
              type="radio"
              name={name}
              value={option}
              checked={selected === option}
              onChange={() => onChange(option === "all" ? null : option)}
              className="sr-only"
            />
            {t(`rate.${option}`)}
          </label>
        ))}
      </div>
      {rate === null && <p className="mt-2 text-xs text-ink-500">{t("rate.hint")}</p>}
    </fieldset>
  );
}

export { RateFilter };
