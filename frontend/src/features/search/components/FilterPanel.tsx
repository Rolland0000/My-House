import { Fragment, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown } from "lucide-react";
import { Button, Checkbox, Input } from "../../../shared/components";
import { useDebouncedUrlDraft } from "../../../shared/hooks/useDebouncedUrlDraft";
import { cn } from "../../../shared/utils/cn";
import { LISTING_STATUSES, LISTING_TYPES, useListingLabels } from "../../listings";
import { PriceRangeFilter } from "./PriceRangeFilter";
import { RateFilter } from "./RateFilter";
import type { SearchCriteria } from "../searchCriteria";

type FilterPatch = Partial<Omit<SearchCriteria, "q" | "page">>;
type FilterSection = "type" | "price" | "place";

interface FilterPanelProps {
  criteria: SearchCriteria;
  /** A new value remounts the text and price fields, dropping their unsent drafts. */
  draftResetKey: number;
  onChange: (patch: FilterPatch) => void;
  onClearAll: () => void;
  /** Set in a bottom sheet: drops the frame and keeps that section only, or every one with "all". */
  section?: FilterSection | "all";
}

function toggle<T>(values: T[], value: T, checked: boolean): T[] {
  return checked ? [...values, value] : values.filter((item) => item !== value);
}

interface TextFilterProps {
  label: string;
  /** Value currently in the URL. */
  value: string;
  onCommit: (value: string) => void;
}

function TextFilter({ label, value, onCommit }: TextFilterProps) {
  const inputId = useId();
  const [draft, setDraft] = useDebouncedUrlDraft(value, onCommit);

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm font-semibold text-text">
        {label}
      </label>
      <Input
        id={inputId}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => draft.trim() !== value && onCommit(draft)}
      />
    </div>
  );
}

function FilterPanel({ criteria, draftResetKey, onChange, onClearAll, section }: FilterPanelProps) {
  const { t } = useTranslation("search");
  const labels = useListingLabels();
  const typeToggleId = useId();
  const typeOptionsId = useId();
  const [isTypeOpen, setIsTypeOpen] = useState(true);
  const showsAll = !section || section === "all";
  const shows = (name: FilterSection) => showsAll || section === name;

  return (
    <div
      className={cn(
        "flex flex-col gap-6",
        !section && "rounded-sm border border-border bg-surface p-5"
      )}
    >
      {shows("type") && (
        <section>
          <h2>
            <button
              id={typeToggleId}
              type="button"
              aria-expanded={isTypeOpen}
              aria-controls={typeOptionsId}
              onClick={() => setIsTypeOpen((open) => !open)}
              className="flex w-full items-center justify-between text-sm font-semibold text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              {t("panel.type")}
              <ChevronDown
                aria-hidden="true"
                className={cn("size-4 text-ink-500", isTypeOpen && "rotate-180")}
              />
            </button>
          </h2>
          <div
            id={typeOptionsId}
            role="group"
            aria-labelledby={typeToggleId}
            hidden={!isTypeOpen}
            className="mt-3 flex flex-col gap-2.5"
          >
            {LISTING_TYPES.map((type) => (
              <Checkbox
                key={type}
                label={labels.type(type)}
                checked={criteria.types.includes(type)}
                onChange={(event) =>
                  onChange({ types: toggle(criteria.types, type, event.target.checked) })
                }
              />
            ))}
          </div>
        </section>
      )}

      {shows("price") && (
        <RateFilter
          rate={criteria.rate}
          onChange={(rate) => onChange({ rate, priceMin: null, priceMax: null })}
        />
      )}

      {shows("price") && criteria.rate && (
        <PriceRangeFilter
          // Sibling of the text fields' Fragment, so it needs a key of its own.
          key={`price-${draftResetKey}-${criteria.rate}`}
          rate={criteria.rate}
          priceMin={criteria.priceMin}
          priceMax={criteria.priceMax}
          onCommit={onChange}
        />
      )}

      {showsAll && (
        <fieldset className="flex flex-col gap-2.5">
          <legend className="mb-3 text-sm font-semibold text-text">{t("panel.status")}</legend>
          {LISTING_STATUSES.map((status) => (
            <Checkbox
              key={status}
              label={labels.availability(status)}
              checked={criteria.statuses.includes(status)}
              onChange={(event) =>
                onChange({ statuses: toggle(criteria.statuses, status, event.target.checked) })
              }
            />
          ))}
        </fieldset>
      )}

      {shows("place") && (
        <Fragment key={draftResetKey}>
          <TextFilter
            label={t("panel.city")}
            value={criteria.city}
            onCommit={(city) => onChange({ city })}
          />
          <TextFilter
            label={t("panel.neighborhood")}
            value={criteria.neighborhood}
            onCommit={(neighborhood) => onChange({ neighborhood })}
          />
        </Fragment>
      )}

      {showsAll && (
        <Button variant="secondary" size="sm" onClick={onClearAll}>
          {t("panel.clearAll")}
        </Button>
      )}
    </div>
  );
}

export { FilterPanel };
export type { FilterPatch, FilterSection };
