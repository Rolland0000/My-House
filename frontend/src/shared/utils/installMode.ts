/** `prompt`: the browser's own install dialog; `ios`: steps to follow by hand; `null`: nothing to offer. */
export type InstallMode = "prompt" | "ios" | null;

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
  return isIos ? "ios" : null;
}
