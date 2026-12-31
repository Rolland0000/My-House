import { useSyncExternalStore } from "react";
import { installMode } from "../utils/installMode";

type InstallPromptEvent = Event & { prompt: () => Promise<void> };

// Listening from module load: the browser fires the event once, long before the Account sheet opens.
let deferredPrompt: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function setDeferredPrompt(event: InstallPromptEvent | null) {
  deferredPrompt = event;
  listeners.forEach((listener) => listener());
}

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  setDeferredPrompt(event as InstallPromptEvent);
});
window.addEventListener("appinstalled", () => setDeferredPrompt(null));

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** How the app can be installed here, and the browser's prompt when it offers one. */
export function useInstallPrompt() {
  const prompt = useSyncExternalStore(subscribe, () => deferredPrompt);
  const mode = installMode({
    isStandalone: isStandalone(),
    hasPrompt: prompt !== null,
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
  });

  // Each event can prompt only once; the browser may fire a new one later.
  async function install() {
    setDeferredPrompt(null);
    await prompt?.prompt();
  }

  return { mode, install };
}
