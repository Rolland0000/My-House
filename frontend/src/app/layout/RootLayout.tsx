import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Outlet, useLocation, useNavigate, type Location } from "react-router";
import { SiteFooter, SiteHeader } from "../../shared/components";
import type { SiteHeaderRole } from "../../shared/components";
import {
  logout,
  OwnerActivationModal,
  useAuth,
  useLeaveSession,
  useResumePendingSignIn,
} from "../../features/auth";
import {
  ownerRequestStatusView,
  publishPath,
  useOwnerRequestStatus,
} from "../../features/owner-request";
import { useProfile } from "../../features/profile";
import { formatInitials } from "../../shared/utils/format";
import { useLoginPath } from "../../shared/hooks/useLoginPath";
import { AccountSheet } from "./AccountSheet";
import { MobileTabBar } from "./MobileTabBar";
import { MobileTopBar } from "./MobileTopBar";
import { useScrollToTop } from "./useScrollToTop";
import { useTouchContextMenuGuard } from "./useTouchContextMenuGuard";
import { removeSessionQueries, useSuspendedRedirect } from "./useSuspendedRedirect";

export function RootLayout() {
  const { status, sessionRole, clearSession } = useAuth();
  const navigate = useNavigate();
  const leaveSession = useLeaveSession();
  const signInPath = useLoginPath();
  const queryClient = useQueryClient();
  useSuspendedRedirect();
  useScrollToTop();
  useTouchContextMenuGuard();
  useResumePendingSignIn();
  // Tied to the location it was opened on: each navigation, back included, brings a new one.
  const location = useLocation();
  const [accountOpenedOn, setAccountOpenedOn] = useState<Location | null>(null);
  const isAccountOpen = accountOpenedOn === location;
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
  const isAdmin = status === "authenticated" && profile?.role === "admin";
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

  const isOwnerRequestPending = ownerRequestView?.state === "pending";
  const signOut = () => endSession(() => leaveSession("/"));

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
      {/* Below lg the mobile bars take over; `contents` keeps the header sticky on wider screens. */}
      <div className="hidden lg:contents">
        <SiteHeader
          role={role}
          user={user}
          ownerRequestStatus={isOwnerRequestPending ? "pending" : null}
          ownerRequestCta={ownerRequestView?.showCta ?? false}
          showAdminLink={isAdmin}
          onSignOut={signOut}
        />
      </div>
      <MobileTopBar />
      <main className="flex-1 pb-(--mh-tab-bar-space)">
        <Outlet />
      </main>
      <div className="hidden lg:contents">
        <SiteFooter variant="public" isOwner={role === "owner"} />
      </div>
      <MobileTabBar
        publishTo={isAdmin ? null : publishPath(role === "owner", isOwnerRequestPending)}
        isOwner={role === "owner"}
        isAccountOpen={isAccountOpen}
        onAccountClick={() => setAccountOpenedOn(isAccountOpen ? null : location)}
      />
      <AccountSheet
        isOpen={isAccountOpen}
        onClose={() => setAccountOpenedOn(null)}
        user={user}
        isOwner={role === "owner"}
        isAdmin={isAdmin}
        isOwnerRequestPending={isOwnerRequestPending}
        showOwnerRequestCta={ownerRequestView?.showCta ?? false}
        onSignOut={signOut}
      />
      <OwnerActivationModal
        isOpen={needsOwnerActivation && !isActivationDismissed}
        onSignInAgain={() => endSession(signInAgain)}
        onClose={() => setIsActivationDismissed(true)}
      />
    </div>
  );
}
