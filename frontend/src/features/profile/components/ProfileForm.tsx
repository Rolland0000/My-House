import { useState } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  Button,
  Card,
  DimensionRule,
  FormField,
  Input,
  Spinner,
  useToast,
} from "../../../shared/components";
import { ApiError } from "../../../shared/api/client";
import { apiErrorMessage } from "../../../shared/i18n/apiErrorMessage";
import { MAX_NAME_LENGTH, MAX_PHONE_LENGTH } from "../../../shared/api/constants";
import { formatInitials } from "../../../shared/utils/format";
import { normalizePhone, PHONE_PLACEHOLDER } from "../../../shared/utils/phone";
import type { Profile } from "../api";
import { useProfile } from "../hooks/useProfile";
import {
  maxLengthOf,
  serverFieldError,
  validate,
  type ProfileFieldErrors as FieldErrors,
} from "../profileValidation";
import { AvatarUpload } from "./AvatarUpload";
import { DeleteAccountSection } from "./DeleteAccountSection";
import { OwnerRequestStatusBlock } from "./OwnerRequestStatusBlock";
import { useUpdateProfile } from "../hooks/useUpdateProfile";

interface ProfileFieldsProps {
  profile: Profile;
}

function ProfileFields({ profile }: ProfileFieldsProps) {
  const { t } = useTranslation(["profile", "common"]);
  const [firstName, setFirstName] = useState(profile.first_name ?? "");
  const [lastName, setLastName] = useState(profile.last_name ?? "");
  const [phone, setPhone] = useState(profile.phone ?? "");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const { showToast } = useToast();
  const update = useUpdateProfile();

  const requestError = update.error instanceof ApiError ? update.error : null;
  const bannerError = requestError && !serverFieldError(requestError.message);

  function fieldErrorText(field: keyof FieldErrors): string | undefined {
    const error = fieldErrors[field];
    if (!error) return undefined;
    if (error === "invalidPhone") return t("common:validation.phone");
    return error === "required"
      ? t("common:validation.required")
      : t("common:validation.maxLength", { max: maxLengthOf(field) });
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const errors = validate(firstName, lastName, phone);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    update.mutate(
      {
        first_name: firstName.trim() || null,
        last_name: lastName.trim(),
        phone: normalizePhone(phone),
      },
      {
        onSuccess: () => showToast(t("updated"), { variant: "success" }),
        onError: (error) => {
          if (!(error instanceof ApiError)) return;
          const fieldError = serverFieldError(error.message);
          if (fieldError) setFieldErrors({ [fieldError.field]: fieldError.error });
        },
      }
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-bold text-ink-900">{t("title")}</h1>
        <DimensionRule width={120} className="mt-3.5 mb-1" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField label={t("firstName")} error={fieldErrorText("firstName")}>
          <Input
            value={firstName}
            maxLength={MAX_NAME_LENGTH}
            onChange={(event) => setFirstName(event.target.value)}
            disabled={update.isPending}
            hasError={Boolean(fieldErrors.firstName)}
          />
        </FormField>

        <FormField label={t("lastName")} required error={fieldErrorText("lastName")}>
          <Input
            value={lastName}
            maxLength={MAX_NAME_LENGTH}
            onChange={(event) => setLastName(event.target.value)}
            disabled={update.isPending}
            hasError={Boolean(fieldErrors.lastName)}
          />
        </FormField>
      </div>

      <FormField label={t("email")} hint={t("emailHint")}>
        <Input value={profile.email} readOnly />
      </FormField>

      <FormField label={t("phone")} required error={fieldErrorText("phone")}>
        <Input
          type="tel"
          autoComplete="tel"
          placeholder={PHONE_PLACEHOLDER}
          value={phone}
          maxLength={MAX_PHONE_LENGTH}
          onChange={(event) => setPhone(event.target.value)}
          disabled={update.isPending}
          hasError={Boolean(fieldErrors.phone)}
        />
      </FormField>

      <p className="text-sm text-text-muted">{t(`role.${profile.role}`)}</p>

      {bannerError && <Alert variant="error">{apiErrorMessage(requestError)}</Alert>}

      <Button type="submit" isLoading={update.isPending} className="self-start">
        {t("save")}
      </Button>
    </form>
  );
}

function ProfileForm() {
  const { t } = useTranslation("profile");
  const { data, isPending, error } = useProfile();

  return (
    <div className="mx-auto w-full max-w-md px-4 py-12">
      <Card>
        {isPending && (
          <div className="flex justify-center py-8">
            <Spinner size="lg" label={t("loading")} />
          </div>
        )}
        {!isPending && error && (
          <Alert variant="error">
            {error instanceof ApiError ? apiErrorMessage(error) : t("unavailable")}
          </Alert>
        )}
        {data && (
          <div className="flex flex-col gap-6">
            <AvatarUpload
              avatarUrl={data.avatar_url ?? null}
              initials={formatInitials(data.first_name, data.last_name)}
            />
            <ProfileFields profile={data} />
            <OwnerRequestStatusBlock role={data.role} />
            {data.role !== "admin" && <DeleteAccountSection isOwner={data.role === "owner"} />}
          </div>
        )}
      </Card>
    </div>
  );
}

export { ProfileForm };
