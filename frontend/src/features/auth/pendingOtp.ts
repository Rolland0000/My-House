const PENDING_OTP_KEY = "mh.pendingOtp";

/** The backend's OTP_TTL_SECONDS default: the request response carries no expiry. */
export const OTP_TTL_MS = 10 * 60 * 1000;

// Only the address and its expiry are kept: never the code, never the registration ticket.
interface PendingOtp {
  email: string;
  expiresAt: number;
}

// Blocked storage (private browsing) only loses the resume.
function attempt<T>(action: () => T): T | null {
  try {
    return action();
  } catch {
    return null;
  }
}

export function savePendingOtp(email: string, now = Date.now(), storage = localStorage): void {
  const entry: PendingOtp = { email, expiresAt: now + OTP_TTL_MS };
  attempt(() => storage.setItem(PENDING_OTP_KEY, JSON.stringify(entry)));
}

export function clearPendingOtp(storage = localStorage): void {
  attempt(() => storage.removeItem(PENDING_OTP_KEY));
}

/** The address a still-valid code was sent to; an expired or malformed entry is erased. */
export function readPendingOtp(now = Date.now(), storage = localStorage): string | null {
  const entry = attempt(
    () => JSON.parse(storage.getItem(PENDING_OTP_KEY) ?? "null") as Partial<PendingOtp> | null
  );
  if (
    typeof entry?.email === "string" &&
    typeof entry.expiresAt === "number" &&
    entry.expiresAt > now
  ) {
    return entry.email;
  }
  clearPendingOtp(storage);
  return null;
}
