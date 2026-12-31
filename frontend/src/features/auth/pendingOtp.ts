const PENDING_OTP_KEY = "mh.pendingOtp";

/** The backend's OTP_TTL_SECONDS default: the request response carries no expiry. */
export const OTP_TTL_MS = 10 * 60 * 1000;

// Never the code, never the registration ticket.
export interface PendingOtp {
  email: string;
  expiresAt: number;
  /** Where to go once signed in. */
  redirect: string;
}

// Blocked site data makes even reading `localStorage` throw: the resume is just lost.
function attempt<T>(action: () => T): T | null {
  try {
    return action();
  } catch {
    return null;
  }
}

export function savePendingOtp(
  email: string,
  redirect: string,
  now = Date.now(),
  storage?: Storage
): void {
  const entry: PendingOtp = { email, expiresAt: now + OTP_TTL_MS, redirect };
  attempt(() => (storage ?? localStorage).setItem(PENDING_OTP_KEY, JSON.stringify(entry)));
}

export function clearPendingOtp(storage?: Storage): void {
  attempt(() => (storage ?? localStorage).removeItem(PENDING_OTP_KEY));
}

/** The sign-in a still-valid code was sent for; an expired or malformed entry is erased. */
export function readPendingOtp(now = Date.now(), storage?: Storage): PendingOtp | null {
  const entry = attempt(
    () =>
      JSON.parse(
        (storage ?? localStorage).getItem(PENDING_OTP_KEY) ?? "null"
      ) as Partial<PendingOtp> | null
  );
  if (
    typeof entry?.email === "string" &&
    typeof entry.redirect === "string" &&
    typeof entry.expiresAt === "number" &&
    entry.expiresAt > now
  ) {
    return { email: entry.email, expiresAt: entry.expiresAt, redirect: entry.redirect };
  }
  clearPendingOtp(storage);
  return null;
}
