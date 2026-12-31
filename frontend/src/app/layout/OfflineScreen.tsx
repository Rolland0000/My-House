import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { WifiOff } from "lucide-react";
import { Button } from "../../shared/components";
import { useOnline } from "../../shared/hooks/useOnline";

// An app opened offline has no data to show yet: a reload is the cleanest retry.
const startedOffline = !navigator.onLine;

/** Covers the app while offline, keeping the page under it (and anything typed) intact. */
export function OfflineScreen() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const isOnline = useOnline();
  if (isOnline) return null;

  function retry() {
    if (startedOffline) window.location.reload();
    else void queryClient.refetchQueries({ type: "active" });
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="offline-title"
      className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-3 bg-bg px-6 text-center"
    >
      <WifiOff className="mb-2 size-10 text-ink-600" aria-hidden="true" />
      <h1 id="offline-title" className="text-lg font-extrabold text-ink-900">
        {t("pwa.offline.title")}
      </h1>
      <p className="max-w-[36ch] text-base text-text-muted">{t("pwa.offline.text")}</p>
      <Button className="mt-3" onClick={retry}>
        {t("actions.retry")}
      </Button>
    </div>
  );
}
