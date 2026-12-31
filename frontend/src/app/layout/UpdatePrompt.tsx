import { useRef, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import { Button } from "../../shared/components";

/** Offers the version a deployment brought; the page reloads only when the user accepts. */
export function UpdatePrompt() {
  const { t } = useTranslation();
  const isAccepted = useRef(false);
  // Accepted in another window: the new version already runs this one, a reload just shows it.
  const [isTakenOver, setIsTakenOver] = useState(false);
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onNeedReload() {
      if (isAccepted.current) window.location.reload();
      else setIsTakenOver(true);
    },
    // Installed apps stay open for days: look for a new version each time one comes back.
    onRegisteredSW(_url, registration) {
      document.addEventListener("visibilitychange", () => {
        // Offline, the check fails and the next return tries again.
        if (document.visibilityState === "visible") registration?.update().catch(() => {});
      });
    },
  });
  if (!needRefresh && !isTakenOver) return null;

  function update() {
    if (isTakenOver) return window.location.reload();
    isAccepted.current = true;
    void updateServiceWorker();
  }

  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-[calc(var(--mh-tab-bar-space)+1rem)] z-40 mx-auto flex max-w-md items-center gap-3 rounded-lg border border-border bg-surface py-2 pr-2 pl-4 text-sm shadow-elevated sm:right-4 sm:left-auto"
    >
      <p className="flex-1 text-text">{t("pwa.update.available")}</p>
      <Button size="sm" onClick={update}>
        {t("pwa.update.action")}
      </Button>
      <button
        type="button"
        aria-label={t("actions.close")}
        onClick={() => {
          setNeedRefresh(false);
          setIsTakenOver(false);
        }}
        className="flex size-9 items-center justify-center text-text-muted hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
