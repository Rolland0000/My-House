import { useState } from "react";
import { useIsMutating } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { UserMinus } from "lucide-react";
import { Alert, Button, Modal } from "../../../shared/components";
import { adminUserMutationKey, type AdminUser } from "../api";
import { useRevokeOwnerRole } from "../hooks/useRevokeOwnerRole";

interface RevokeOwnerActionProps {
  user: AdminUser;
}

function RevokeOwnerAction({ user }: RevokeOwnerActionProps) {
  const { t } = useTranslation(["admin", "common"]);
  const [isOpen, setIsOpen] = useState(false);
  const revoke = useRevokeOwnerRole(user.id);
  const isRowBusy = useIsMutating({ mutationKey: adminUserMutationKey(user.id) }) > 0;

  function handleOpen() {
    revoke.reset();
    setIsOpen(true);
  }

  function handleClose() {
    if (revoke.isPending) return;
    setIsOpen(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        disabled={isRowBusy}
        aria-label={t("users.revokeLabel", { email: user.email })}
        className="flex items-center gap-1 text-sm font-semibold whitespace-nowrap text-ink-500 hover:text-ink-900 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <UserMinus className="size-4" aria-hidden="true" />
        {t("users.revoke")}
      </button>

      <Modal
        isOpen={isOpen}
        onClose={handleClose}
        title={t("users.revokeTitle")}
        footer={
          <>
            <Button variant="secondary" onClick={handleClose} disabled={revoke.isPending}>
              {t("common:actions.cancel")}
            </Button>
            <Button
              variant="danger"
              onClick={() => revoke.mutate(undefined, { onSuccess: () => setIsOpen(false) })}
              isLoading={revoke.isPending}
            >
              {t("users.revoke")}
            </Button>
          </>
        }
      >
        <p className="selectable mb-2 font-bold break-words text-ink-900">{user.email}</p>
        <p className="text-sm text-text">{t("users.revokeText")}</p>
        {revoke.isError && (
          <Alert variant="error" className="mt-4">
            {t("users.revokeFailed")}
          </Alert>
        )}
      </Modal>
    </>
  );
}

export { RevokeOwnerAction };
