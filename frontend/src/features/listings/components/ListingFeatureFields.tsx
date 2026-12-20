import { useWatch, type Control, type FieldErrors, type UseFormRegister } from "react-hook-form";
import type { UseFormSetValue } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Checkbox, FormField, Input } from "../../../shared/components";
import type { ListingAmenity } from "../api";
import { useListingLabels } from "../labels";
import { featuresOfType, ROOM_COUNT_FIELDS, type RoomCountField } from "../listingFeatures";
import {
  integerFieldRule,
  ROOM_COUNT_MAX,
  ROOM_COUNT_MIN,
  type ListingFormValues,
} from "../listingFormValidation";

interface ListingFeatureFieldsProps {
  control: Control<ListingFormValues>;
  register: UseFormRegister<ListingFormValues>;
  setValue: UseFormSetValue<ListingFormValues>;
  errors: FieldErrors<ListingFormValues>;
  fieldError: (field: RoomCountField) => string | undefined;
}

/** Room counts and checkboxes that match the selected type; nothing until one is selected. */
function ListingFeatureFields({
  control,
  register,
  setValue,
  errors,
  fieldError,
}: ListingFeatureFieldsProps) {
  const { t } = useTranslation("listings");
  const labels = useListingLabels();
  const type = useWatch({ control, name: "type" });
  const ticked = useWatch({ control, name: "amenities" });
  if (!type) return null;

  const { hasRoomCounts, amenities } = featuresOfType(type);

  function toggle(amenity: ListingAmenity, isTicked: boolean) {
    const others = ticked.filter((value) => value !== amenity);
    setValue("amenities", isTicked ? [...others, amenity] : others, { shouldDirty: true });
  }

  return (
    <div
      // Replays the opening animation only when the set of fields changes.
      key={String(hasRoomCounts)}
      className="flex animate-mh-panel flex-col gap-5 rounded-md border border-border bg-paper-50 p-4"
    >
      {hasRoomCounts && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {ROOM_COUNT_FIELDS.map((field) => (
            <FormField key={field} label={t(`form.${field}`)} error={fieldError(field)}>
              <Input
                type="number"
                step={1}
                inputMode="numeric"
                placeholder="0"
                hasError={Boolean(errors[field])}
                {...register(field, integerFieldRule(ROOM_COUNT_MIN, ROOM_COUNT_MAX))}
              />
            </FormField>
          ))}
        </div>
      )}
      <fieldset>
        <legend className="mb-2.5 text-sm font-semibold text-text">{t("form.amenities")}</legend>
        <div className="flex flex-wrap gap-x-7 gap-y-3">
          {amenities.map((amenity) => (
            <Checkbox
              key={amenity}
              label={labels.amenity(amenity)}
              checked={ticked.includes(amenity)}
              onChange={(event) => toggle(amenity, event.target.checked)}
            />
          ))}
        </div>
      </fieldset>
    </div>
  );
}

export { ListingFeatureFields };
