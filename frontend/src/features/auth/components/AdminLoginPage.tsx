import { useState } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, useSearchParams } from "react-router";
import { Alert, Button, FormField, Input, Spinner } from "../../../shared/components";
import { ApiError } from "../../../shared/api/client";
import { apiErrorMessage } from "../../../shared/i18n/apiErrorMessage";
import { useCountdown } from "../../../shared/hooks/useCountdown";
import { formatCountdown } from "../../../shared/utils/format";
import { RETURN_TO_PARAM, safeAdminReturnTo } from "../../../shared/utils/returnTo";
import { ADMIN_LOCKED_FALLBACK_SECONDS } from "../constants";
import { useAdminLogin } from "../hooks/useAdminLogin";
import { useAuth } from "../hooks/useAuth";

const ADMIN_LOCKED_CODE = "ADMIN_LOGIN_LOCKED";

function AdminLoginPage() {
  const { t } = useTranslation("auth");
  const { status, sessionRole } = useAuth();
  const [searchParams] = useSearchParams();
  const returnTo = safeAdminReturnTo(searchParams.get(RETURN_TO_PARAM));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [hasMissingFields, setHasMissingFields] = useState(false);
  const { secondsLeft, start } = useCountdown();
  const adminLogin = useAdminLogin();

  if (status === "bootstrapping") {
    return (
      <div className="flex justify-center py-16">
        <Spinner size="lg" />
      </div>
    );
  }

  // A signed-in non-admin stays on the form: sending them to /admin would only bounce them home.
  if (status === "authenticated" && sessionRole === "admin") {
    return <Navigate to={returnTo} replace />;
  }

  const isLocked = secondsLeft > 0;
  const apiError =
    adminLogin.error &&
    !(adminLogin.error instanceof ApiError && adminLogin.error.code === ADMIN_LOCKED_CODE)
      ? apiErrorMessage(adminLogin.error)
      : null;
  const formError = hasMissingFields ? t("admin.missingFields") : undefined;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!email.trim() || !password) {
      setHasMissingFields(true);
      return;
    }
    setHasMissingFields(false);

    adminLogin.mutate(
      { email: email.trim(), password },
      {
        onError: (error) => {
          setPassword("");
          if (error instanceof ApiError && error.code === ADMIN_LOCKED_CODE) {
            start(error.retryAfterSeconds ?? ADMIN_LOCKED_FALLBACK_SECONDS);
          }
        },
      }
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      <div>
        <h1 className="text-[22px] font-bold text-ink-900">{t("admin.title")}</h1>
        <p className="text-sm text-text-muted">{t("admin.intro")}</p>
      </div>

      <FormField label={t("admin.email")} required>
        <Input
          type="email"
          autoComplete="username"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={adminLogin.isPending}
        />
      </FormField>

      <FormField label={t("admin.password")} required error={formError}>
        <Input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          disabled={adminLogin.isPending}
          hasError={Boolean(formError)}
        />
      </FormField>

      {isLocked && (
        <Alert variant="warning">{t("admin.locked", { time: formatCountdown(secondsLeft) })}</Alert>
      )}

      {apiError && <Alert variant="error">{apiError}</Alert>}

      <Button type="submit" isLoading={adminLogin.isPending} disabled={isLocked}>
        {isLocked ? t("retryIn", { time: formatCountdown(secondsLeft) }) : t("admin.submit")}
      </Button>
    </form>
  );
}

export { AdminLoginPage };
