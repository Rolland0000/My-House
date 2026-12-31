import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Outlet, useNavigate } from "react-router";
import { SiteFooter, SiteHeader } from "../../shared/components";
import type { SiteHeaderRole } from "../../shared/components";
import { logout, OwnerActivationModal, useAuth, useLeaveSession } from "../../features/auth";
import { ownerRequestStatusView, useOwnerRequestStatus } from "../../features/owner-request";
import { useProfile } from "../../features/profile";
import { formatInitials } from "../../shared/utils/format";
import { useLoginPath } from "../../shared/hooks/useLoginPath";
import { useScrollToTop } from "./useScrollToTop";
import { removeSessionQueries, useSuspendedRedirect } from "./useSuspendedRedirect";

export function RootLayout() {
  const { status, sessionRole, clearSession } = useAuth();
  const navigate = useNavigate();
  const leaveSession = useLeaveSession();
  const signInPath = useLoginPath();
  const queryClient = useQueryClient();
  useSuspendedRedirect();
  useScrollToTop();
  const { data: profile, isFetchedAfterMount: isProfileFresh } = useProfile({
    enabled: status === "authenticated",
  });

  const role: SiteHeaderRole =
    status === "authenticated" && profile?.role === "owner"
      ? "owner"
      : status === "authenticated"
        ? "seeker"
        : "public";

  // Admins also browse with the seeker header, but can't apply — only real seekers get the CTA.
  const isSeeker = status === "authenticated" && profile?.role === "seeker";
  const { data: ownerRequest } = useOwnerRequestStatus({ enabled: isSeeker });
  const ownerRequestView =
    isSeeker && ownerRequest !== undefined
      ? ownerRequestStatusView(ownerRequest, profile?.role)
      : null;

  const user =
    status === "authenticated" && profile
      ? {
          initials: formatInitials(profile.first_name, profile.last_name) || "?",
          name: [profile.first_name, profile.last_name].filter(Boolean).join(" ") || profile.email,
        }
      : null;

  // An owner approved mid-session still holds a seeker token until it is reissued.
  // The cached profile may belong to the previous user, so wait for a fresh read.
  const [isActivationDismissed, setIsActivationDismissed] = useState(false);
  const needsOwnerActivation =
    status === "authenticated" &&
    sessionRole === "seeker" &&
    isProfileFresh &&
    profile?.role === "owner";

  async function endSession(leave: () => void | Promise<void>) {
    try {
      await logout();
    } finally {
      await leave();
      removeSessionQueries(queryClient);
    }
  }

  // The sign-in page sends a signed-in visitor back, so the session is cleared first.
  function signInAgain() {
    clearSession();
    navigate(signInPath);
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader
        role={role}
        user={user}
        ownerRequestStatus={ownerRequestView?.state === "pending" ? "pending" : null}
        ownerRequestCta={ownerRequestView?.showCta ?? false}
        showAdminLink={status === "authenticated" && profile?.role === "admin"}
        onSignOut={() => endSession(() => leaveSession("/"))}
      />
      <main className="flex-1">
        <Outlet />
      </main>
      <SiteFooter variant="public" isOwner={role === "owner"} />
      <OwnerActivationModal
        isOpen={needsOwnerActivation && !isActivationDismissed}
        onSignInAgain={() => endSession(signInAgain)}
        onClose={() => setIsActivationDismissed(true)}
      />
    </div>
  );
}
