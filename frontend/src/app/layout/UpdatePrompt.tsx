import { useRegisterSW } from "virtual:pwa-register/react";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import { Button } from "../../shared/components";

/** Offers the version a deployment brought; the page reloads only when the user accepts. */
export function UpdatePrompt() {
  const { t } = useTranslation();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    // Installed apps stay open for days: look for a new version each time one comes back.
    onRegisteredSW(_url, registration) {
      document.addEventListener("visibilitychange", () => {
        // Offline, the check fails and the next return tries again.
        if (document.visibilityState === "visible") registration?.update().catch(() => {});
      });
    },
  });
  if (!needRefresh) return null;

  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-[calc(var(--mh-tab-bar-space)+1rem)] z-40 mx-auto flex max-w-md items-center gap-3 rounded-lg border border-border bg-surface py-2 pr-2 pl-4 text-sm shadow-elevated sm:right-4 sm:left-auto"
    >
      <p className="flex-1 text-text">{t("pwa.update.available")}</p>
      <Button size="sm" onClick={() => updateServiceWorker(true)}>
        {t("pwa.update.action")}
      </Button>
      <button
        type="button"
        aria-label={t("actions.close")}
        onClick={() => setNeedRefresh(false)}
        className="flex size-9 items-center justify-center text-text-muted hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
