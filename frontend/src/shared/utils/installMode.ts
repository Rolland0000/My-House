/** `prompt`: the browser's own install dialog; `ios`/`manual`: steps to follow by hand; `null`: already installed. */
export type InstallMode = "prompt" | "ios" | "manual" | null;

interface InstallContext {
  isStandalone: boolean;
  hasPrompt: boolean;
  userAgent: string;
  maxTouchPoints: number;
}

export function installMode({
  isStandalone,
  hasPrompt,
  userAgent,
  maxTouchPoints,
}: InstallContext): InstallMode {
  if (isStandalone) return null;
  if (hasPrompt) return "prompt";
  // iPadOS Safari presents itself as a Mac; only its touch screen tells them apart.
  const isIos =
    /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  // Without a prompt (not offered yet, or dismissed), the browser menu still installs it.
  return isIos ? "ios" : "manual";
}
