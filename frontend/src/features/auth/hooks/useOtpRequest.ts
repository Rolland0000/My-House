import { useMutation } from "@tanstack/react-query";
import { requestOtp } from "../api";
import { savePendingOtp } from "../pendingOtp";

export function useOtpRequest() {
  return useMutation({
    mutationFn: (email: string) => requestOtp(email),
    retry: false,
    // A resend restarts the validity window.
    onSuccess: (_, email) => savePendingOtp(email),
  });
}
