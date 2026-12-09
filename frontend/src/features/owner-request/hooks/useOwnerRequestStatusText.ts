import { useTranslation } from "react-i18next";
import type { OwnerRequestViewState } from "../ownerRequestStatusView";

/** Badge, title and description of an owner-request state, in the active language. */
export function useOwnerRequestStatusText() {
  const { t } = useTranslation("ownerRequest");
  return (state: OwnerRequestViewState) => ({
    badge: t(`status.${state}.badge`),
    title: t(`status.${state}.title`),
    description: t(`status.${state}.description`),
  });
}
