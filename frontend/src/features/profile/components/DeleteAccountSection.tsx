import { useState } from "react";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { Alert, Button, Input, Modal, useToast } from "../../../shared/components";
import { ApiError } from "../../../shared/api/client";
import { apiErrorMessage } from "../../../shared/i18n/apiErrorMessage";
import { useAuth } from "../../auth";
import { useDeleteAccount } from "../hooks/useDeleteAccount";

interface DeleteAccountSectionProps {
  isOwner: boolean;
}

function DeleteAccountSection({ isOwner }: DeleteAccountSectionProps) {
  const { t } = useTranslation(["profile", "common"]);
  // Typed by the user, so it follows the interface language.
  const confirmWord = t("delete.confirmWord");
  const [isOpen, setIsOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const { clearSession } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const deleteAccount = useDeleteAccount();

  function handleClose() {
    if (deleteAccount.isPending) return;
    setIsOpen(false);
    setConfirmText("");
  }

  function handleConfirm() {
    if (confirmText !== confirmWord) return;
    deleteAccount.mutate(undefined, {
      onSuccess: () => {
        clearSession();
        navigate("/", { replace: true });
        showToast(t("delete.deleted"), { variant: "success" });
      },
    });
  }

  const requestError = deleteAccount.error instanceof ApiError ? deleteAccount.error : null;
  const canConfirm = confirmText === confirmWord;

  return (
    <section className="flex flex-col gap-3 border border-error/40 p-5">
      <div>
        <p className="font-bold text-ink-900">{t("delete.title")}</p>
        <p className="max-w-[56ch] text-sm text-text">
          {isOwner ? t("delete.introOwner") : t("delete.intro")}
        </p>
      </div>

      <Button
        type="button"
        variant="danger-outline"
        className="self-start"
        onClick={() => setIsOpen(true)}
      >
        {t("delete.title")}
      </Button>

      <Modal
        isOpen={isOpen}
        onClose={handleClose}
        title={t("delete.modalTitle")}
        footer={
          <>
            <Button variant="secondary" onClick={handleClose} disabled={deleteAccount.isPending}>
              {t("common:actions.cancel")}
            </Button>
            <Button
              variant="danger"
              onClick={handleConfirm}
              isLoading={deleteAccount.isPending}
              disabled={!canConfirm}
            >
              {t("delete.confirm")}
            </Button>
          </>
        }
      >
        <p className="mb-4 text-sm text-text">
          {isOwner ? t("delete.modalTextOwner") : t("delete.modalText")}
        </p>
        <label className="mb-1.5 block text-sm font-semibold text-text" htmlFor="delete-confirm">
          {t("delete.confirmLabel", { word: confirmWord })}
        </label>
        <Input
          id="delete-confirm"
          value={confirmText}
          onChange={(event) => setConfirmText(event.target.value)}
          autoComplete="off"
        />
        {requestError && (
          <Alert variant="error" className="mt-4">
            {apiErrorMessage(requestError)}
          </Alert>
        )}
      </Modal>
    </section>
  );
}

export { DeleteAccountSection };
export type { DeleteAccountSectionProps };
