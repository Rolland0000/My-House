import { useEffect } from "react";
import { useNavigate } from "react-router";
import { loginPath } from "../../../shared/utils/returnTo";
import { readPendingOtp } from "../pendingOtp";
import { useAuth } from "./useAuth";

// Once per page load: coming back from the sign-in page on purpose must not bounce the user there.
let isChecked = false;

/** An installed app relaunches on its start page: while a code sent earlier is still valid, it
 *  goes back to the code screen. The read also erases an expired entry. */
export function useResumePendingSignIn() {
  const { status } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (isChecked || status === "bootstrapping") return;
    isChecked = true;
    const pending = readPendingOtp();
    if (pending && status === "anonymous") navigate(loginPath(pending.redirect), { replace: true });
  }, [status, navigate]);
}
