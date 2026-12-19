import { useEffect } from "react";
import { useLocation, useNavigationType } from "react-router";

/** Starts each newly opened page at the top. Back and forward, and updates that replace
 *  the URL in place (search filters), leave the scroll position alone. */
export function useScrollToTop() {
  const { key } = useLocation();
  const navigationType = useNavigationType();
  useEffect(() => {
    if (navigationType === "PUSH") window.scrollTo(0, 0);
  }, [key, navigationType]);
}
