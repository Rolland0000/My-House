import { useMutation } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { RETURN_TO_PARAM, safeReturnTo } from "../../../shared/utils/returnTo";
import { requestOtp } from "../api";
import { savePendingOtp } from "../pendingOtp";

export function useOtpRequest() {
  const [searchParams] = useSearchParams();
  const returnTo = safeReturnTo(searchParams.get(RETURN_TO_PARAM));
  return useMutation({
    mutationFn: (email: string) => requestOtp(email),
    retry: false,
    // A resend restarts the validity window.
    onSuccess: (_, email) => savePendingOtp(email, returnTo),
  });
}
