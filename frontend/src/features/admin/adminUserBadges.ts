import type { BadgeTone } from "../../shared/components";
import type { AccountState, UserRole } from "./api";

/** Labels are under `admin:role` and `admin:accountState`. */
export const ROLE_BADGE_TONE: Record<UserRole, BadgeTone> = {
  seeker: "neutral",
  owner: "brass",
  admin: "warning",
};

export const STATE_BADGE_TONE: Record<AccountState, BadgeTone> = {
  active: "success",
  suspended: "error",
};

export function userState(isActive: boolean): AccountState {
  return isActive ? "active" : "suspended";
}
