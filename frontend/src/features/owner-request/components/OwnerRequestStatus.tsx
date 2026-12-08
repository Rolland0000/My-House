import { Link, useNavigate } from "react-router";
import { Trans, useTranslation } from "react-i18next";
import { useFormatters } from "../../../shared/hooks/useFormatters";
import { Alert, Badge, Card, EmptyState, Spinner } from "../../../shared/components";
import { useProfile } from "../../profile";
import { useOwnerRequestStatus } from "../hooks/useOwnerRequestStatus";
import { useOwnerRequestStatusText } from "../hooks/useOwnerRequestStatusText";
import { ownerRequestStatusView } from "../ownerRequestStatusView";

function OwnerRequestStatus() {
  const { t } = useTranslation("ownerRequest");
  const { formatDate } = useFormatters();
  const statusText = useOwnerRequestStatusText();
  const navigate = useNavigate();
  const { data, isPending, error } = useOwnerRequestStatus();
  // The role tells an approved request apart from one whose owner access was withdrawn.
  const { data: profile, isPending: isProfilePending } = useProfile();

  if (isPending || isProfilePending) {
    return (
      <div className="flex justify-center py-16">
        <Spinner size="lg" />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-md px-4 py-12">
      <Card>
        {error && <Alert variant="error">{t("statusPage.unavailable")}</Alert>}
        {!error && data === null && (
          <EmptyState
            title={t("statusPage.noRequestTitle")}
            description={t("statusPage.noRequestText")}
            primaryAction={{
              label: t("statusPage.goToProfile"),
              onClick: () => navigate("/profile"),
            }}
          />
        )}
        {!error &&
          data &&
          (() => {
            const view = ownerRequestStatusView(data, profile?.role);
            const text = statusText(view.state);
            return (
              <div className="flex flex-col gap-3">
                <Badge tone={view.badgeTone}>{text.badge}</Badge>
                <h1 className="text-2xl font-bold text-ink-900">{text.title}</h1>
                <p className="text-sm text-text-muted">{text.description}</p>
                {view.adminNote && (
                  <p className="text-sm text-text-muted">
                    <Trans
                      t={t}
                      i18nKey="statusPage.adminNote"
                      values={{ note: view.adminNote }}
                      components={{ label: <span className="font-semibold" /> }}
                    />
                  </p>
                )}
                <p className="text-sm text-text-muted">
                  {t("statusPage.submittedOn", { date: formatDate(data.created_at) })}
                </p>
                <Link
                  to={view.showCta ? "/owner-request" : "/profile"}
                  className="text-sm font-semibold text-primary underline"
                >
                  {view.showCta ? t("statusPage.submitNew") : t("statusPage.backToProfile")}
                </Link>
              </div>
            );
          })()}
      </Card>
    </div>
  );
}

export { OwnerRequestStatus };
