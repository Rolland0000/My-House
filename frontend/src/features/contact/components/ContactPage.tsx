import { useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Clock, Mail, MapPin, Phone } from "lucide-react";
import { Alert, Button, Card, FormField, Input, TextArea } from "../../../shared/components";
import { ApiError } from "../../../shared/api/client";
import { COMPANY_INFO } from "../../../shared/utils/companyInfo";
import {
  EMAIL_MAX_CHARS,
  MESSAGE_MAX_CHARS,
  MESSAGE_MIN_CHARS,
  NAME_MAX_CHARS,
  validateContactMessage,
  type ContactMessageError,
  type ContactMessageErrors,
} from "../contactMessageValidation";
import { useSendContactMessage } from "../hooks/useSendContactMessage";

function isRateLimited(error: unknown): boolean {
  return error instanceof ApiError && error.status === 429;
}

const FIELD_MAX_CHARS: Record<keyof ContactMessageErrors, number> = {
  name: NAME_MAX_CHARS,
  email: EMAIL_MAX_CHARS,
  message: MESSAGE_MAX_CHARS,
};

interface DetailProps {
  icon: typeof Mail;
  label: string;
  children: ReactNode;
}

function Detail({ icon: Icon, label, children }: DetailProps) {
  return (
    <li className="flex gap-3">
      <Icon className="mt-0.5 size-5 flex-none text-ink-500" aria-hidden="true" />
      <div>
        <p className="text-sm font-semibold text-ink-900">{label}</p>
        <div className="text-sm text-text">{children}</div>
      </div>
    </li>
  );
}

function ContactPage() {
  const { t } = useTranslation("contact");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<ContactMessageErrors>({});
  const sendMessage = useSendContactMessage();

  function fieldError(field: keyof ContactMessageErrors): string | undefined {
    const error: ContactMessageError | undefined = errors[field];
    if (!error) return undefined;
    return t(`form.errors.${error}`, { max: FIELD_MAX_CHARS[field], min: MESSAGE_MIN_CHARS });
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const found = validateContactMessage({ name, email, message });
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    sendMessage.mutate(
      { name: name.trim(), email: email.trim(), message: message.trim() },
      {
        onSuccess: () => {
          setName("");
          setEmail("");
          setMessage("");
        },
      }
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1112px] px-4 py-10 sm:px-7">
      <header className="mb-8 max-w-2xl">
        <h1 className="text-3xl font-bold text-ink-900">{t("page.title")}</h1>
        <p className="mt-2 text-text-muted">{t("page.intro")}</p>
      </header>

      <div className="grid gap-8 md:grid-cols-[1fr_1.4fr]">
        <Card>
          <h2 className="mb-4 text-lg font-semibold text-ink-900">{t("page.detailsTitle")}</h2>
          <ul className="flex flex-col gap-4">
            <Detail icon={Mail} label={t("page.email")}>
              <a
                href={`mailto:${COMPANY_INFO.email}`}
                className="selectable underline hover:text-ink-900"
              >
                {COMPANY_INFO.email}
              </a>
            </Detail>
            <Detail icon={Phone} label={t("page.phone")}>
              <a href={COMPANY_INFO.phoneHref} className="selectable underline hover:text-ink-900">
                {COMPANY_INFO.phoneDisplay}
              </a>
            </Detail>
            <Detail icon={MapPin} label={t("page.location")}>
              {t("page.locationValue")}
            </Detail>
            <Detail icon={Clock} label={t("page.hours")}>
              {t("page.hoursValue")}
            </Detail>
          </ul>
        </Card>

        <Card>
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
            <h2 className="text-lg font-semibold text-ink-900">{t("form.title")}</h2>

            {sendMessage.isSuccess && (
              <Alert variant="success" title={t("form.sentTitle")}>
                {t("form.sentText")}
              </Alert>
            )}
            {sendMessage.isError && (
              <Alert variant="error">
                {isRateLimited(sendMessage.error) ? t("form.rateLimited") : t("form.sendFailed")}
              </Alert>
            )}

            <FormField label={t("form.name")} required error={fieldError("name")}>
              <Input
                autoComplete="name"
                maxLength={NAME_MAX_CHARS}
                value={name}
                onChange={(event) => setName(event.target.value)}
                disabled={sendMessage.isPending}
                hasError={Boolean(errors.name)}
              />
            </FormField>

            <FormField label={t("form.email")} required error={fieldError("email")}>
              <Input
                type="email"
                autoComplete="email"
                maxLength={EMAIL_MAX_CHARS}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                disabled={sendMessage.isPending}
                hasError={Boolean(errors.email)}
              />
            </FormField>

            <FormField label={t("form.message")} required error={fieldError("message")}>
              <TextArea
                rows={6}
                maxLength={MESSAGE_MAX_CHARS}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                disabled={sendMessage.isPending}
                hasError={Boolean(errors.message)}
              />
            </FormField>

            <Button type="submit" className="w-fit" isLoading={sendMessage.isPending}>
              {t("form.submit")}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}

export { ContactPage };
