import { useState } from "react";
import type { FormEvent } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Alert, Button, FormField, Input } from "../../../shared/components";
import { ApiError } from "../../../shared/api/client";
import { apiErrorMessage } from "../../../shared/i18n/apiErrorMessage";
import { MAX_NAME_LENGTH, MAX_PHONE_LENGTH } from "../../../shared/api/constants";
import { isCameroonPhone, normalizePhone, PHONE_PLACEHOLDER } from "../../../shared/utils/phone";
import { useRegister } from "../hooks/useRegister";

interface RegistrationFormProps {
  email: string;
  registrationTicket: string;
  onRegistered: () => void;
  onAccountExists: () => void;
}

/** Fields that failed their check; the message is looked up when rendering, so it follows the language. */
interface FieldErrors {
  lastName?: true;
  phone?: "required" | "phone";
}

function RegistrationForm({
  email,
  registrationTicket,
  onRegistered,
  onAccountExists,
}: RegistrationFormProps) {
  const { t } = useTranslation(["auth", "common"]);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const register = useRegister();

  const error = register.error instanceof ApiError ? register.error : null;
  const alreadyExists = error?.code === "EMAIL_ALREADY_EXISTS";

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const errors: FieldErrors = {};
    if (!lastName.trim()) errors.lastName = true;
    if (!phone.trim()) errors.phone = "required";
    else if (!isCameroonPhone(phone)) errors.phone = "phone";
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    register.mutate(
      {
        registration_ticket: registrationTicket,
        first_name: firstName.trim() || null,
        last_name: lastName.trim(),
        phone: normalizePhone(phone),
      },
      { onSuccess: onRegistered }
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      <div>
        <h1 className="text-[22px] font-bold text-ink-900">{t("register.title")}</h1>
        <p className="text-sm text-text-muted">{t("register.intro")}</p>
      </div>

      <FormField label={t("register.firstName")}>
        <Input
          value={firstName}
          maxLength={MAX_NAME_LENGTH}
          onChange={(event) => setFirstName(event.target.value)}
          disabled={register.isPending}
        />
      </FormField>

      <FormField
        label={t("register.lastName")}
        required
        error={fieldErrors.lastName && t("common:validation.required")}
      >
        <Input
          value={lastName}
          maxLength={MAX_NAME_LENGTH}
          onChange={(event) => setLastName(event.target.value)}
          disabled={register.isPending}
          hasError={Boolean(fieldErrors.lastName)}
        />
      </FormField>

      <FormField label={t("register.email")}>
        <Input value={email} readOnly />
      </FormField>

      <FormField
        label={t("register.phone")}
        required
        error={fieldErrors.phone && t(`common:validation.${fieldErrors.phone}`)}
      >
        <Input
          type="tel"
          autoComplete="tel"
          placeholder={PHONE_PLACEHOLDER}
          value={phone}
          maxLength={MAX_PHONE_LENGTH}
          onChange={(event) => setPhone(event.target.value)}
          disabled={register.isPending}
          hasError={Boolean(fieldErrors.phone)}
        />
      </FormField>

      {alreadyExists && (
        <Alert variant="warning">
          <Trans
            t={t}
            i18nKey="register.alreadyExists"
            components={{
              signIn: (
                <button
                  type="button"
                  onClick={onAccountExists}
                  className="font-semibold underline"
                />
              ),
            }}
          />
        </Alert>
      )}

      {error && !alreadyExists && <Alert variant="error">{apiErrorMessage(error)}</Alert>}

      <Button type="submit" isLoading={register.isPending}>
        {t("register.submit")}
      </Button>
    </form>
  );
}

export { RegistrationForm };
export type { RegistrationFormProps };
