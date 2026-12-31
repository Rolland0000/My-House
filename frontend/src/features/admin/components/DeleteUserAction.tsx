import { useState } from "react";
import { useIsMutating } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Trash2 } from "lucide-react";
import { Alert, Button, Modal } from "../../../shared/components";
import { adminUserMutationKey, type AdminUser } from "../api";
import { useDeleteAdminUser } from "../hooks/useDeleteAdminUser";

interface DeleteUserActionProps {
  user: AdminUser;
}

function DeleteUserAction({ user }: DeleteUserActionProps) {
  const { t } = useTranslation(["admin", "common"]);
  const [isOpen, setIsOpen] = useState(false);
  const deletion = useDeleteAdminUser(user.id);
  const isRowBusy = useIsMutating({ mutationKey: adminUserMutationKey(user.id) }) > 0;

  function handleOpen() {
    deletion.reset();
    setIsOpen(true);
  }

  function handleClose() {
    if (deletion.isPending) return;
    setIsOpen(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        disabled={isRowBusy}
        aria-label={t("common.deleteLabel", { name: user.email })}
        className="flex items-center gap-1 text-sm font-semibold text-ink-500 hover:text-ink-900 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Trash2 className="size-4" aria-hidden="true" />
        {t("common.delete")}
      </button>

      <Modal
        isOpen={isOpen}
        onClose={handleClose}
        title={t("users.deleteTitle")}
        footer={
          <>
            <Button variant="secondary" onClick={handleClose} disabled={deletion.isPending}>
              {t("common:actions.cancel")}
            </Button>
            <Button
              variant="danger"
              onClick={() => deletion.mutate()}
              isLoading={deletion.isPending}
            >
              {t("common.deletePermanently")}
            </Button>
          </>
        }
      >
        <p className="selectable mb-2 font-bold break-words text-ink-900">{user.email}</p>
        <p className="text-sm text-text">{t("users.deleteText")}</p>
        {deletion.isError && (
          <Alert variant="error" className="mt-4">
            {t("users.deleteFailed")}
          </Alert>
        )}
      </Modal>
    </>
  );
}

export { DeleteUserAction };
