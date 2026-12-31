import { useCallback } from "react";
import { flushSync } from "react-dom";
import { useNavigate, type NavigateOptions } from "react-router";
import { useAuth } from "./useAuth";

/** Ends the session on a public page. Leaving first keeps a route guard
 *  from redirecting to sign-in. */
export function useLeaveSession() {
  const { clearSession } = useAuth();
  const navigate = useNavigate();

  return useCallback(
    async (destination: string, options?: NavigateOptions) => {
      await navigate(destination, { ...options, flushSync: true });
      // Rendered before returning, so later cache changes refetch nothing private.
      flushSync(clearSession);
    },
    [clearSession, navigate]
  );
}
