import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useToast } from "../../../shared/components";
import { useLeaveSession } from "../../auth";
import { deleteAccount } from "../api";

export function useDeleteAccount() {
  const { t } = useTranslation("profile");
  const leaveSession = useLeaveSession();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  return useMutation({
    mutationFn: deleteAccount,
    retry: false,
    // Declared on the mutation so it still runs if the dialog unmounts mid-request.
    onSuccess: async () => {
      await leaveSession("/", { replace: true });
      void queryClient.resetQueries();
      showToast(t("delete.deleted"), { variant: "success" });
    },
  });
}
