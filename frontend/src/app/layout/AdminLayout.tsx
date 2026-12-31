import { useQueryClient } from "@tanstack/react-query";
import { Outlet } from "react-router";
import { SiteHeader } from "../../shared/components";
import { logout, useLeaveSession } from "../../features/auth";
import { removeAdminQueries, useOwnerRequestQueue } from "../../features/admin";
import { removeOwnerScopedQueries } from "../../features/listings";
import { useProfile } from "../../features/profile";

export function AdminLayout() {
  const leaveSession = useLeaveSession();
  const queryClient = useQueryClient();
  // per_page: 1 only to read pagination.total for the header badge — a separate
  // cache entry from the queue list's own query, not meant to share one.
  const { data: profile } = useProfile();
  const { data } = useOwnerRequestQueue({ status: "pending", page: 1, per_page: 1 });

  async function handleSignOut() {
    try {
      await logout();
    } finally {
      await leaveSession("/");
      removeOwnerScopedQueries(queryClient);
      removeAdminQueries(queryClient);
    }
  }

  // The back office keeps text selection on touch screens: its data is meant to be copied.
  return (
    <div className="selectable flex min-h-screen flex-col">
      <SiteHeader
        role="admin"
        adminEmail={profile?.email}
        pendingRequestCount={data?.pagination.total}
        onSignOut={handleSignOut}
      />
      <main className="flex-1 bg-paper-50">
        <Outlet />
      </main>
    </div>
  );
}
