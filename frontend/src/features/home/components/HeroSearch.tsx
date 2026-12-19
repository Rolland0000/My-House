import { useId, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { Search } from "lucide-react";
import { Button, FormField, Input, Select } from "../../../shared/components";
import { useFormatters } from "../../../shared/hooks/useFormatters";
import { PRICE_CURRENCY } from "../../../shared/utils/format";
import { searchPath } from "../../../shared/utils/searchPath";
import { FEATURED_CITIES } from "../../../shared/utils/siteLinks";
import { LISTING_TYPES, useListingLabels } from "../../listings";

/** Monthly rent ceilings, in whole XAF. */
const BUDGETS = [50_000, 100_000, 200_000, 350_000, 500_000] as const;

const FIELD_CLASS = "min-h-12 text-[16px]";

function HeroSearch() {
  const { t } = useTranslation("home");
  const labels = useListingLabels();
  const { formatPrice } = useFormatters();
  const navigate = useNavigate();
  const citiesId = useId();
  const [city, setCity] = useState("");
  const [type, setType] = useState("");
  const [budget, setBudget] = useState("");

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    navigate(searchPath({ city, type, priceMax: Number(budget) || undefined }));
  }

  return (
    <form
      role="search"
      aria-label={t("search.label")}
      onSubmit={handleSubmit}
      className="grid gap-4 rounded-sm border-t-4 border-primary bg-surface p-5 shadow-elevated sm:grid-cols-2 sm:p-6 lg:grid-cols-[1.3fr_1fr_1fr_auto] lg:items-end"
    >
      <FormField label={t("search.city")}>
        <Input
          value={city}
          onChange={(event) => setCity(event.target.value)}
          list={citiesId}
          placeholder={t("search.cityPlaceholder")}
          className={FIELD_CLASS}
        />
      </FormField>
      <FormField label={t("search.type")}>
        <Select
          value={type}
          onChange={(event) => setType(event.target.value)}
          options={[
            { value: "", label: t("search.anyType") },
            ...LISTING_TYPES.map((value) => ({ value, label: labels.type(value) })),
          ]}
          className={FIELD_CLASS}
        />
      </FormField>
      <FormField label={t("search.budget")}>
        <Select
          value={budget}
          onChange={(event) => setBudget(event.target.value)}
          options={[
            { value: "", label: t("search.anyBudget") },
            ...BUDGETS.map((amount) => ({
              value: String(amount),
              label: t("search.budgetOption", {
                amount: formatPrice(amount),
                currency: PRICE_CURRENCY,
              }),
            })),
          ]}
          className={FIELD_CLASS}
        />
      </FormField>
      <Button type="submit" className="min-h-12 px-7 text-[16px]">
        <Search className="size-4.5" aria-hidden="true" />
        {t("search.submit")}
      </Button>
      <datalist id={citiesId}>
        {FEATURED_CITIES.map(({ name }) => (
          <option key={name} value={name} />
        ))}
      </datalist>
    </form>
  );
}

export { HeroSearch };
