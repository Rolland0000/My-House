import { useTranslation } from "react-i18next";
import { X } from "lucide-react";

interface OwnerFilterChipProps {
  /** "" when the owner's name isn't known yet. */
  ownerName: string;
  onRemove: () => void;
}

function OwnerFilterChip({ ownerName, onRemove }: OwnerFilterChipProps) {
  const { t } = useTranslation();
  const label = ownerName
    ? t("filterChip.ownerListings", { name: ownerName })
    : t("filterChip.ownerListingsUnnamed");
  return (
    <div className="inline-flex w-fit items-center gap-1 rounded-sm border border-border bg-surface py-1 pr-1 pl-3 text-sm font-semibold text-ink-900">
      {label}
      <button
        type="button"
        aria-label={t("filterChip.remove", { label })}
        onClick={onRemove}
        className="flex size-6 items-center justify-center rounded-sm text-ink-500 hover:text-ink-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}

export { OwnerFilterChip };
