import { Link } from "react-router";
import { Trans, useTranslation } from "react-i18next";
import { Alert, Badge, Spinner } from "../../../shared/components";
import {
  ownerRequestStatusView,
  useOwnerRequestStatus,
  useOwnerRequestStatusText,
} from "../../owner-request";
import type { Profile } from "../api";

interface OwnerRequestStatusBlockProps {
  role: Profile["role"];
}

/**
 * Hidden for owner or admin with no request on record: neither can apply
 * (admin is blocked server-side), so there's nothing to show or act on.
 */
function OwnerRequestStatusBlock({ role }: OwnerRequestStatusBlockProps) {
  const { t } = useTranslation(["profile", "ownerRequest"]);
  const statusText = useOwnerRequestStatusText();
  const { data, isPending, error } = useOwnerRequestStatus();

  if (isPending) {
    return (
      <div className="flex justify-center border-b border-border pb-6">
        <Spinner size="sm" label={t("ownerRequest.loading")} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="border-b border-border pb-6">
        <Alert variant="error">{t("ownerRequest.unavailable")}</Alert>
      </div>
    );
  }

  if (data === undefined) return null;
  if ((role === "owner" || role === "admin") && data === null) return null;

  const view = ownerRequestStatusView(data, role);
  const text = statusText(view.state);

  return (
    <div className="flex flex-col gap-2 border-b border-border pb-6">
      <Badge tone={view.badgeTone}>{text.badge}</Badge>
      <h2 className="text-base font-semibold text-ink-900">{text.title}</h2>
      <p className="text-sm text-text-muted">{text.description}</p>
      {view.adminNote && (
        <p className="text-sm text-text-muted">
          <Trans
            t={t}
            i18nKey="ownerRequest:statusPage.adminNote"
            values={{ note: view.adminNote }}
            components={{ label: <span className="font-semibold" /> }}
          />
        </p>
      )}
      {view.showCta && (
        <Link to="/owner-request" className="text-sm font-semibold text-primary underline">
          {view.state === "no-request" ? text.title : t("ownerRequest.submitNew")}
        </Link>
      )}
    </div>
  );
}

export { OwnerRequestStatusBlock };
