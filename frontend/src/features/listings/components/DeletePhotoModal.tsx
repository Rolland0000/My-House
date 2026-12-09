import { useTranslation } from "react-i18next";
import { Alert, Button, Modal } from "../../../shared/components";
import { isCoverRequiredError } from "../listingPhotos";

interface DeletePhotoModalProps {
  isOpen: boolean;
  isPending: boolean;
  error: unknown;
  onConfirm: () => void;
  onClose: () => void;
}

function DeletePhotoModal({ isOpen, isPending, error, onConfirm, onClose }: DeletePhotoModalProps) {
  const { t } = useTranslation(["listings", "common"]);
  function handleClose() {
    if (isPending) return;
    onClose();
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={t("photos.deleteTitle")}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={handleClose} disabled={isPending}>
            {t("common:actions.cancel")}
          </Button>
          <Button variant="danger" onClick={onConfirm} isLoading={isPending}>
            {t("photos.deleteConfirm")}
          </Button>
        </>
      }
    >
      <p className="text-sm text-text">{t("photos.deleteText")}</p>
      {Boolean(error) && (
        <Alert variant="error" className="mt-4">
          {isCoverRequiredError(error) ? t("photos.coverRequired") : t("photos.deleteFailed")}
        </Alert>
      )}
    </Modal>
  );
}

export { DeletePhotoModal };
export type { DeletePhotoModalProps };
