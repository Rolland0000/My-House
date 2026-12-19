import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { EmptyState } from "../../../shared/components";

function ListingNotFound() {
  const { t } = useTranslation("listings");
  const navigate = useNavigate();

  return (
    <div className="mx-auto max-w-2xl px-6 py-16">
      <EmptyState
        title={t("notFound.title")}
        description={t("notFound.text")}
        secondaryAction={{ label: t("detail.back"), onClick: () => navigate("/listings") }}
      />
    </div>
  );
}

export { ListingNotFound };
