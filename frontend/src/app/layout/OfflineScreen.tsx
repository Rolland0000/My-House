import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { WifiOff } from "lucide-react";
import { Button } from "../../shared/components";
import { useOnline } from "../../shared/hooks/useOnline";

// Opened offline, the app has neither session nor data: it starts over once the network is back.
const startedOffline = !navigator.onLine;
if (startedOffline)
  window.addEventListener("online", () => window.location.reload(), { once: true });

/** Covers the app while offline, keeping the page under it (and anything typed) intact.
 *  A modal `<dialog>` takes focus and makes that page inert, so keys never reach it. */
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
    <dialog
      ref={(dialog) => {
        if (dialog && !dialog.open) dialog.showModal();
      }}
      onCancel={(event) => event.preventDefault()}
      // Chrome lets a repeated Escape close it anyway: it opens again while still offline.
      onClose={(event) => {
        if (event.currentTarget.isConnected) event.currentTarget.showModal();
      }}
      aria-labelledby="offline-title"
      className="m-0 flex size-full max-h-none max-w-none flex-col items-center justify-center gap-3 bg-bg px-6 text-center"
    >
      <WifiOff className="mb-2 size-10 text-ink-600" aria-hidden="true" />
      <h1 id="offline-title" className="text-lg font-extrabold text-ink-900">
        {t("pwa.offline.title")}
      </h1>
      <p className="max-w-[36ch] text-base text-text-muted">{t("pwa.offline.text")}</p>
      <Button className="mt-3" onClick={retry}>
        {t("actions.retry")}
      </Button>
    </dialog>
  );
}
