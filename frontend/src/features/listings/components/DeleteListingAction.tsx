import { useState } from "react";
import { useIsMutating } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Trash2 } from "lucide-react";
import { Alert, Button, Modal } from "../../../shared/components";
import { useDeleteListing } from "../hooks/useDeleteListing";
import { LISTING_STATUS_MUTATION_KEY } from "../hooks/useUpdateListingStatus";

interface DeleteListingActionProps {
  listingId: string;
  listingTitle: string;
}

function DeleteListingAction({ listingId, listingTitle }: DeleteListingActionProps) {
  const { t } = useTranslation(["listings", "common"]);
  const [isOpen, setIsOpen] = useState(false);
  const deletion = useDeleteListing(listingId);
  // A delete landing first would make that status change end in a 404 and a second toast.
  const isStatusPending =
    useIsMutating({ mutationKey: [...LISTING_STATUS_MUTATION_KEY, listingId] }) > 0;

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
        disabled={isStatusPending}
        aria-label={t("owner.deleteLabel", { title: listingTitle })}
        className="flex items-center gap-1 text-sm font-semibold text-ink-500 max-lg:min-h-11 hover:text-ink-900 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Trash2 className="size-4" aria-hidden="true" />
        {t("owner.delete")}
      </button>

      <Modal
        isOpen={isOpen}
        onClose={handleClose}
        title={t("deleteListing.title")}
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
              {t("deleteListing.confirm")}
            </Button>
          </>
        }
      >
        <p className="mb-2 font-bold break-words text-ink-900">{listingTitle}</p>
        <p className="text-sm text-text">{t("deleteListing.text")}</p>
        {deletion.isError && (
          <Alert variant="error" className="mt-4">
            {t("deleteListing.failed")}
          </Alert>
        )}
      </Modal>
    </>
  );
}

export { DeleteListingAction };
export type { DeleteListingActionProps };
