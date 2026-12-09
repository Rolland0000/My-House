import { useState } from "react";
import { useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useFormatters } from "../../../shared/hooks/useFormatters";
import { apiErrorMessage } from "../../../shared/i18n/apiErrorMessage";
import {
  Alert,
  Badge,
  Button,
  Card,
  Modal,
  Spinner,
  TextArea,
  useToast,
} from "../../../shared/components";
import { useOwnerRequestDetail } from "../hooks/useOwnerRequestDetail";
import { useReviewOwnerRequest } from "../hooks/useReviewOwnerRequest";
import { OWNER_REQUEST_STATUS_TONE } from "../ownerRequestStatusBadge";
import { isAlreadyReviewed } from "../reviewErrorMessage";
import { DocumentViewer } from "./DocumentViewer";

function OwnerRequestDetail() {
  const { t } = useTranslation(["admin", "common", "ownerRequest"]);
  const { formatDate } = useFormatters();
  const { id } = useParams<{ id: string }>();
  const { data, isPending, error } = useOwnerRequestDetail(id);
  const reviewMutation = useReviewOwnerRequest();
  const { showToast } = useToast();
  const [adminNote, setAdminNote] = useState("");
  const [isRejectConfirmOpen, setIsRejectConfirmOpen] = useState(false);

  if (!id) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-10">
        <Alert variant="error">{t("request.notFound")}</Alert>
      </div>
    );
  }

  if (isPending) {
    return (
      <div className="flex justify-center py-16">
        <Spinner size="lg" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-10">
        <Alert variant="error">{t("request.notFound")}</Alert>
      </div>
    );
  }

  const reviewError = (error: unknown) =>
    isAlreadyReviewed(error) ? t("request.alreadyDecided") : apiErrorMessage(error);
  // A type outside the known list is shown as sent.
  const idType = t(
    `ownerRequest:form.idTypes.${data.identity_data.id_type}` as "ownerRequest:form.idTypes.passport",
    {
      defaultValue: data.identity_data.id_type,
    }
  );
  const isPendingReview = data.status === "pending";
  const isReviewing = reviewMutation.isPending;
  const requestId = data.id;

  function handleApprove() {
    reviewMutation.mutate(
      { id: requestId, status: "approved", adminNote: adminNote || undefined },
      {
        onSuccess: () => showToast(t("request.approved"), { variant: "success" }),
        onError: (err) => showToast(reviewError(err), { variant: "error" }),
      }
    );
  }

  function handleRejectConfirm() {
    reviewMutation.mutate(
      { id: requestId, status: "rejected", adminNote: adminNote || undefined },
      {
        onSuccess: () => showToast(t("request.rejected"), { variant: "success" }),
        onError: (err) => showToast(reviewError(err), { variant: "error" }),
        onSettled: () => setIsRejectConfirmOpen(false),
      }
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10">
      <div className="mb-6 flex items-center gap-3">
        <h1 className="min-w-0 text-2xl font-bold text-ink-900">{data.full_name}</h1>
        <Badge tone={OWNER_REQUEST_STATUS_TONE[data.status]}>
          {t(`requestStatus.${data.status}`)}
        </Badge>
      </div>

      <Card className="mb-4 flex flex-col gap-2">
        <h2 className="text-sm font-semibold text-text-muted">{t("request.applicant")}</h2>
        <p className="text-sm text-text">{data.email}</p>
        <p className="text-sm text-text">{data.phone}</p>
        {data.secondary_phone && <p className="text-sm text-text">{data.secondary_phone}</p>}
        <p className="text-xs text-text-muted">
          {t("request.submittedOn", { date: formatDate(data.created_at) })}
        </p>
        {data.reviewed_at && (
          <p className="text-xs text-text-muted">
            {t("request.reviewedOn", { date: formatDate(data.reviewed_at) })}
          </p>
        )}
      </Card>

      <Card className="mb-4 flex flex-col gap-2">
        <h2 className="text-sm font-semibold text-text-muted">{t("request.identity")}</h2>
        <p className="text-sm text-text">{data.identity_data.full_name}</p>
        <p className="text-sm text-text">
          {t("request.identityDocument", { type: idType, number: data.identity_data.id_number })}
        </p>
      </Card>

      {data.admin_note && (
        <Card className="mb-4 flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-text-muted">{t("request.adminNote")}</h2>
          <p className="text-sm text-text">{data.admin_note}</p>
        </Card>
      )}

      <Card className="mb-4 flex flex-col gap-4">
        <h2 className="text-sm font-semibold text-text-muted">{t("request.documents")}</h2>
        <div className="flex flex-wrap gap-6">
          {data.documents.map((doc) => (
            <DocumentViewer key={doc.doc_id} requestId={data.id} doc={doc} />
          ))}
        </div>
      </Card>

      {isPendingReview && (
        <Card className="flex flex-col gap-4">
          <h2 className="text-sm font-semibold text-text-muted">{t("request.decision")}</h2>
          <TextArea
            aria-label={t("request.adminNote")}
            placeholder={t("request.notePlaceholder")}
            value={adminNote}
            onChange={(event) => setAdminNote(event.target.value)}
            rows={3}
            disabled={isReviewing}
          />
          <div className="flex justify-end gap-3">
            <Button
              variant="danger-outline"
              onClick={() => setIsRejectConfirmOpen(true)}
              disabled={isReviewing}
            >
              {t("request.reject")}
            </Button>
            <Button
              onClick={handleApprove}
              isLoading={isReviewing && reviewMutation.variables?.status === "approved"}
              disabled={isReviewing}
            >
              {t("request.approve")}
            </Button>
          </div>
        </Card>
      )}

      <Modal
        isOpen={isRejectConfirmOpen}
        onClose={() => !isReviewing && setIsRejectConfirmOpen(false)}
        title={t("request.rejectTitle")}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setIsRejectConfirmOpen(false)}
              disabled={isReviewing}
            >
              {t("common:actions.cancel")}
            </Button>
            <Button
              variant="danger"
              onClick={handleRejectConfirm}
              isLoading={isReviewing && reviewMutation.variables?.status === "rejected"}
              disabled={isReviewing}
            >
              {t("request.rejectConfirm")}
            </Button>
          </>
        }
      >
        <p className="text-sm text-text">{t("request.rejectText")}</p>
      </Modal>
    </div>
  );
}

export { OwnerRequestDetail };
