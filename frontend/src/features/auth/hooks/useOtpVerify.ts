import { useMutation } from "@tanstack/react-query";
import { verifyOtp } from "../api";
import { clearPendingOtp } from "../pendingOtp";
import { useAuth } from "./useAuth";

interface VerifyOtpParams {
  email: string;
  code: string;
}

export function useOtpVerify() {
  const { setSession } = useAuth();

  return useMutation({
    mutationFn: ({ email, code }: VerifyOtpParams) => verifyOtp(email, code),
    retry: false,
    // A new user has no session yet — only the registration ticket.
    onSuccess: ({ data }) => {
      clearPendingOtp();
      if (data.access_token) setSession(data.access_token);
    },
  });
}
