import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Button, Modal } from "../../../shared/components";
import { usePublishListing } from "../hooks/usePublishListing";
import { isPhotoRequired } from "../listingPublication";

interface PublishListingActionProps {
  listingId: string;
  hasPhoto: boolean;
  describedById: string;
}

function PublishListingAction({ listingId, hasPhoto, describedById }: PublishListingActionProps) {
  const { t } = useTranslation(["listings", "common"]);
  const [isOpen, setIsOpen] = useState(false);
  const publication = usePublishListing(listingId);

  function handleOpen() {
    publication.reset();
    setIsOpen(true);
  }

  function handleClose() {
    if (publication.isPending) return;
    setIsOpen(false);
  }

  function handlePublish() {
    publication.mutate(undefined, {
      onError: (error) => {
        if (isPhotoRequired(error)) setIsOpen(false);
      },
    });
  }

  return (
    <>
      <Button size="sm" onClick={handleOpen} disabled={!hasPhoto} aria-describedby={describedById}>
        {t("publish.button")}
      </Button>

      <Modal
        isOpen={isOpen}
        onClose={handleClose}
        title={t("publish.title")}
        footer={
          <>
            <Button variant="secondary" onClick={handleClose} disabled={publication.isPending}>
              {t("common:actions.cancel")}
            </Button>
            <Button onClick={handlePublish} isLoading={publication.isPending}>
              {t("publish.button")}
            </Button>
          </>
        }
      >
        <p className="text-sm text-text">{t("publish.text")}</p>
        {publication.isError && !isPhotoRequired(publication.error) && (
          <Alert variant="error" className="mt-4">
            {t("publish.failed")}
          </Alert>
        )}
      </Modal>
    </>
  );
}

export { PublishListingAction };
