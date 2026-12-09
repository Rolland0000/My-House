import type { components } from "../../shared/api/types";
import type { BadgeTone } from "../../shared/components";
import type { OwnerRequest } from "./api";

type Role = components["schemas"]["Role"];

export type OwnerRequestViewState =
  "no-request" | "pending" | "approved" | "rejected" | "withdrawn";

/** The badge, title and description of each state are under `ownerRequest:status.<state>`. */
export interface OwnerRequestStatusView {
  state: OwnerRequestViewState;
  badgeTone: BadgeTone;
  showCta: boolean;
  adminNote: string | null;
}

type BaseView = Omit<OwnerRequestStatusView, "adminNote">;

const VIEWS: Record<OwnerRequestViewState, BaseView> = {
  "no-request": {
    state: "no-request",
    badgeTone: "neutral",
    showCta: true,
  },
  pending: {
    state: "pending",
    badgeTone: "warning",
    showCta: false,
  },
  approved: {
    state: "approved",
    badgeTone: "success",
    showCta: false,
  },
  rejected: {
    state: "rejected",
    badgeTone: "error",
    showCta: true,
  },
  withdrawn: {
    state: "withdrawn",
    badgeTone: "neutral",
    showCta: true,
  },
};

/**
 * `data` is `null` when the caller has never applied. An approved request held
 * by a seeker means an admin revoked the owner role afterwards.
 */
export function ownerRequestStatusView(
  data: OwnerRequest | null,
  role?: Role
): OwnerRequestStatusView {
  const isWithdrawn = data?.status === "approved" && role === "seeker";
  const base = !data ? VIEWS["no-request"] : isWithdrawn ? VIEWS.withdrawn : VIEWS[data.status];
  const adminNote = data?.status === "rejected" ? (data.admin_note ?? null) : null;
  return { ...base, adminNote };
}
