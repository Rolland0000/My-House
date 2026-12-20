import { useEffect, useRef, type ChangeEvent, type KeyboardEvent } from "react";
import { useForm, useWatch, type UseFormRegisterReturn } from "react-hook-form";
import { useNavigate } from "react-router";
import { Trans, useTranslation } from "react-i18next";
import type { UseMutationResult } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  DimensionRule,
  FormField,
  Input,
  Select,
  TextArea,
} from "../../../shared/components";
import { ApiError } from "../../../shared/api/client";
import { useFormatters } from "../../../shared/hooks/useFormatters";
import { apiErrorMessage } from "../../../shared/i18n/apiErrorMessage";
import { PRICE_CURRENCY } from "../../../shared/utils/format";
import { LISTING_TYPES, useListingLabels } from "../labels";
import type { ListingDetail, ListingRequest } from "../api";
import {
  DESCRIPTION_MAX_LENGTH,
  DESCRIPTION_MIN_LENGTH,
  PRICE_MAX,
  PRICE_MIN,
  SURFACE_M2_MAX,
  SURFACE_M2_MIN,
  TITLE_MAX_LENGTH,
  TITLE_MIN_LENGTH,
  FIELD_LIMITS,
  integerFieldRule,
  listingRequestProblem,
  placeNameFieldRule,
  requiredFieldRule,
  serverFieldToFormField,
  type ListingFieldErrorCode,
  toListingPayload,
  trimmedTextFieldRule,
  type ListingFormValues,
} from "../listingFormValidation";
import { priceUnit } from "../listingFeatures";
import { ListingFeatureFields } from "./ListingFeatureFields";

type ListingFormMode = "create" | "edit";

/** Units the bound messages append to a number field's limits. */
const FIELD_UNITS: Partial<Record<keyof ListingFormValues, string>> = {
  price: ` ${PRICE_CURRENCY}`,
  surfaceM2: " m²",
};

const FIELD_LABEL_KEYS = {
  title: "form.title",
  description: "form.moreDetails",
  type: "form.type",
  price: "form.price",
  surfaceM2: "form.surface",
  rooms: "form.rooms",
  bedrooms: "form.bedrooms",
  livingRooms: "form.livingRooms",
  showers: "form.showers",
  kitchens: "form.kitchens",
  amenities: "form.amenities",
  city: "form.city",
  neighborhood: "form.neighborhood",
} as const satisfies Record<keyof ListingFormValues, string>;

/** Keys a number input would accept for a sign or an exponent, which price and surface never need. */
const NON_DIGIT_NUMBER_KEYS = new Set(["-", "+", "e", "E"]);

/** Keeps price and surface to digits: blocks the sign keys, and strips what a paste lets through. */
function digitsOnly<Name extends string>(registration: UseFormRegisterReturn<Name>) {
  return {
    ...registration,
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
      if (NON_DIGIT_NUMBER_KEYS.has(event.key)) event.preventDefault();
    },
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      const digits = event.target.value.replace(/\D/g, "");
      if (digits !== event.target.value) event.target.value = digits;
      return registration.onChange(event);
    },
  };
}

/** Grey while the field only shows its example, white once the user types. */
const EXAMPLE_CLASS = "placeholder-shown:bg-paper-50";

interface ListingFormProps {
  mode: ListingFormMode;
  mutation: UseMutationResult<{ data: ListingDetail }, Error, ListingRequest>;
  initialValues?: ListingFormValues;
  onCancel?: () => void;
}

function ListingForm({ mode, mutation, initialValues, onCancel }: ListingFormProps) {
  const { t } = useTranslation(["listings", "common"]);
  const { formatPrice } = useFormatters();
  const navigate = useNavigate();
  const labels = useListingLabels();
  const typeOptions = LISTING_TYPES.map((value) => ({ value, label: labels.type(value) }));

  const {
    control,
    register,
    handleSubmit,
    setError,
    setValue,
    reset,
    formState: { errors },
  } = useForm<ListingFormValues>({
    defaultValues: {
      title: "",
      description: "",
      type: "",
      amenities: [],
      city: "",
      neighborhood: "",
    },
  });

  const tickedAmenities = useWatch({ control, name: "amenities" });
  const priceLabel = t(priceUnit(tickedAmenities) === "night" ? "form.priceNightly" : "form.price");

  // Prefill once: a later refetch of the listing must not wipe what the user typed.
  const hasPrefilled = useRef(false);
  useEffect(() => {
    if (!initialValues || hasPrefilled.current) return;
    hasPrefilled.current = true;
    reset(initialValues);
  }, [initialValues, reset]);

  const requestError = mutation.error instanceof ApiError ? mutation.error : null;
  const requestProblem = listingRequestProblem(requestError);

  function fieldError(field: keyof ListingFormValues): string | undefined {
    const code = errors[field]?.message as ListingFieldErrorCode | undefined;
    if (!code) return undefined;
    const { min, max } = FIELD_LIMITS[field];
    return t(`form.errors.${code}`, {
      min: min === undefined ? "" : formatPrice(min),
      max: max === undefined ? "" : formatPrice(max),
      unit: FIELD_UNITS[field] ?? "",
    });
  }

  function serverFieldLabel(serverField: string): string {
    const formField = serverFieldToFormField(serverField);
    return formField ? t(FIELD_LABEL_KEYS[formField]) : serverField;
  }

  function onSubmit(values: ListingFormValues) {
    mutation.mutate(toListingPayload(values), {
      onSuccess: (response) => {
        // Replace in edit mode so Back from the detail page doesn't reopen the submitted form.
        navigate(`/listings/${response.data.id}`, { replace: mode === "edit" });
      },
      onError: (error) => {
        if (!(error instanceof ApiError) || error.code !== "VALIDATION_FAILED") return;
        for (const fieldError of error.fieldErrors) {
          const formField = serverFieldToFormField(fieldError.field);
          const code: ListingFieldErrorCode = "server";
          if (formField) setError(formField, { type: "server", message: code });
        }
      },
    });
  }

  const disabled = mutation.isPending;

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-12">
      <Card>
        <form noValidate onSubmit={handleSubmit(onSubmit)}>
          <fieldset disabled={disabled} className="flex flex-col gap-5">
            <div>
              <h1 className="text-2xl font-bold text-ink-900">{t(`form.${mode}.title`)}</h1>
              <DimensionRule width={120} className="mt-3.5 mb-1" />
              <p className="text-sm text-text-muted">
                <Trans
                  t={t}
                  i18nKey="form.requiredNote"
                  components={{ star: <span className="font-semibold text-error" /> }}
                />
              </p>
              {mode === "edit" && (
                <p className="mt-1 text-sm text-text-muted">{t("form.edit.publicationNote")}</p>
              )}
            </div>

            {requestError && (
              <Alert variant="error">
                {requestProblem
                  ? t(`form.requestErrors.${requestProblem}`)
                  : apiErrorMessage(requestError)}
                {requestError.fieldErrors.length > 0 && (
                  <ul className="mt-1 list-disc pl-5">
                    {requestError.fieldErrors.map((serverError) => (
                      <li key={`${serverError.field}-${serverError.message}`}>
                        {t("form.errors.serverField", {
                          field: serverFieldLabel(serverError.field),
                        })}
                      </li>
                    ))}
                  </ul>
                )}
              </Alert>
            )}

            <FormField label={t("form.title")} required error={fieldError("title")}>
              <Input
                placeholder={t("form.titleExample")}
                className={EXAMPLE_CLASS}
                hasError={Boolean(errors.title)}
                {...register("title", trimmedTextFieldRule(TITLE_MIN_LENGTH, TITLE_MAX_LENGTH))}
              />
            </FormField>

            <FormField label={t("form.type")} required error={fieldError("type")}>
              <Select
                options={typeOptions}
                placeholder={t("form.typePlaceholder")}
                hasError={Boolean(errors.type)}
                {...register("type", requiredFieldRule)}
              />
            </FormField>

            <ListingFeatureFields
              control={control}
              register={register}
              setValue={setValue}
              errors={errors}
              fieldError={fieldError}
            />

            <div className="grid grid-cols-2 gap-4">
              <FormField label={priceLabel} required error={fieldError("price")}>
                <Input
                  type="number"
                  min={PRICE_MIN}
                  step={1}
                  inputMode="numeric"
                  hasError={Boolean(errors.price)}
                  {...digitsOnly(
                    register("price", {
                      ...requiredFieldRule,
                      ...integerFieldRule(PRICE_MIN, PRICE_MAX),
                    })
                  )}
                />
              </FormField>

              <FormField label={t("form.surface")} error={fieldError("surfaceM2")}>
                <Input
                  type="number"
                  min={SURFACE_M2_MIN}
                  step={1}
                  inputMode="numeric"
                  hasError={Boolean(errors.surfaceM2)}
                  {...digitsOnly(
                    register("surfaceM2", integerFieldRule(SURFACE_M2_MIN, SURFACE_M2_MAX))
                  )}
                />
              </FormField>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField label={t("form.city")} required error={fieldError("city")}>
                <Input
                  hasError={Boolean(errors.city)}
                  {...register("city", placeNameFieldRule())}
                />
              </FormField>

              <FormField label={t("form.neighborhood")} required error={fieldError("neighborhood")}>
                <Input
                  hasError={Boolean(errors.neighborhood)}
                  {...register("neighborhood", placeNameFieldRule())}
                />
              </FormField>
            </div>

            <FormField label={t("form.moreDetails")} required error={fieldError("description")}>
              <TextArea
                rows={5}
                placeholder={t("form.moreDetailsExample")}
                className={EXAMPLE_CLASS}
                hasError={Boolean(errors.description)}
                {...register(
                  "description",
                  trimmedTextFieldRule(DESCRIPTION_MIN_LENGTH, DESCRIPTION_MAX_LENGTH)
                )}
              />
            </FormField>

            <div className="flex flex-wrap gap-3">
              <Button type="submit" isLoading={mutation.isPending}>
                {t(`form.${mode}.submit`)}
              </Button>
              {onCancel && (
                <Button type="button" variant="secondary" onClick={onCancel}>
                  {t("common:actions.cancel")}
                </Button>
              )}
            </div>
          </fieldset>
        </form>
      </Card>
    </div>
  );
}

export { ListingForm };
export type { ListingFormProps };
