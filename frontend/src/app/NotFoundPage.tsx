import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { EmptyState } from "../shared/components";

export function NotFoundPage() {
  const { t } = useTranslation("common");
  const navigate = useNavigate();

  return (
    <div className="mx-auto max-w-2xl px-6 py-16">
      <EmptyState
        title={t("pageNotFound.title")}
        description={t("pageNotFound.text")}
        secondaryAction={{ label: t("pageNotFound.backHome"), onClick: () => navigate("/") }}
      />
    </div>
  );
}
