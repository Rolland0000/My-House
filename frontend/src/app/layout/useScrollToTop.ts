import { useEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router";

/** Starts each newly opened page at the top. Back and forward, updates that replace the URL in
 *  place (search filters), and entries that keep the URL (the photo viewer) leave it alone. */
export function useScrollToTop() {
  const { key, pathname, search } = useLocation();
  const navigationType = useNavigationType();
  const url = pathname + search;
  // Null at mount: a layout opened by a PUSH (from the sign-in page) starts at the top too.
  const lastUrl = useRef<string | null>(null);
  useEffect(() => {
    if (navigationType === "PUSH" && url !== lastUrl.current) window.scrollTo(0, 0);
    lastUrl.current = url;
  }, [key, url, navigationType]);
}
