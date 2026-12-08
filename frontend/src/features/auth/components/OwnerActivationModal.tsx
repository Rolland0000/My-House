import { useTranslation } from "react-i18next";
import { Button, Modal } from "../../../shared/components";

interface OwnerActivationModalProps {
  isOpen: boolean;
  onSignInAgain: () => void;
  onClose: () => void;
}

function OwnerActivationModal({ isOpen, onSignInAgain, onClose }: OwnerActivationModalProps) {
  const { t } = useTranslation("auth");
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t("activation.title")}
      size="sm"
      footer={<Button onClick={onSignInAgain}>{t("activation.signInAgain")}</Button>}
    >
      <p className="text-sm text-text-muted">{t("activation.text")}</p>
    </Modal>
  );
}

export { OwnerActivationModal };
export type { OwnerActivationModalProps };
