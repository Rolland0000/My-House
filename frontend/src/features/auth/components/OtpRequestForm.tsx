import { useState } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Button, FormField, Input } from "../../../shared/components";
import { ApiError } from "../../../shared/api/client";
import { useCountdown } from "../../../shared/hooks/useCountdown";
import { formatCountdown } from "../../../shared/utils/format";
import { apiErrorMessage } from "../../../shared/i18n/apiErrorMessage";
import { useOtpRequest } from "../hooks/useOtpRequest";
import { OTP_RATE_LIMIT_COOLDOWN_SECONDS } from "../constants";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface OtpRequestFormProps {
  initialEmail?: string;
  onRequested: (email: string) => void;
}

function OtpRequestForm({ initialEmail = "", onRequested }: OtpRequestFormProps) {
  const { t } = useTranslation("auth");
  const [email, setEmail] = useState(initialEmail);
  const [hasFormError, setHasFormError] = useState(false);
  const { secondsLeft, start } = useCountdown();
  const otpRequest = useOtpRequest();

  const isCoolingDown = secondsLeft > 0;
  const genericError =
    otpRequest.error instanceof ApiError && otpRequest.error.code !== "OTP_RATE_LIMITED"
      ? apiErrorMessage(otpRequest.error)
      : null;
  const formError = hasFormError ? t("request.invalidEmail") : undefined;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmedEmail = email.trim();
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setHasFormError(true);
      return;
    }
    setHasFormError(false);

    otpRequest.mutate(trimmedEmail, {
      onSuccess: () => onRequested(trimmedEmail),
      onError: (error) => {
        if (error instanceof ApiError && error.code === "OTP_RATE_LIMITED") {
          start(error.retryAfterSeconds ?? OTP_RATE_LIMIT_COOLDOWN_SECONDS);
        }
      },
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      <div>
        <h1 className="text-[22px] font-bold text-ink-900">{t("request.title")}</h1>
        <p className="text-sm text-text-muted">{t("request.intro")}</p>
      </div>

      <FormField label={t("request.email")} required error={formError}>
        <Input
          type="email"
          autoComplete="email"
          placeholder={t("request.emailPlaceholder")}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={otpRequest.isPending || isCoolingDown}
          hasError={Boolean(formError)}
        />
      </FormField>

      {isCoolingDown && (
        <Alert variant="warning">
          {t("request.tooManyRequests", { time: formatCountdown(secondsLeft) })}
        </Alert>
      )}

      {genericError && <Alert variant="error">{genericError}</Alert>}

      <Button type="submit" isLoading={otpRequest.isPending} disabled={isCoolingDown}>
        {isCoolingDown ? t("retryIn", { time: formatCountdown(secondsLeft) }) : t("request.submit")}
      </Button>

      <p className="text-sm text-text-muted">{t("request.terms")}</p>
    </form>
  );
}

export { OtpRequestForm };
export type { OtpRequestFormProps };
