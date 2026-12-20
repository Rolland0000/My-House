import { lazy, Suspense, type ComponentType } from "react";
import { createBrowserRouter, Navigate } from "react-router";
import { AuthLayout } from "./layout/AuthLayout";
import { NotFoundPage } from "./NotFoundPage";
import { RequireAuth } from "./RequireAuth";
import { RequireAdmin } from "./RequireAdmin";
import { RequireOwner } from "./RequireOwner";
import { RootLayout } from "./layout/RootLayout";
import { AdminLayout } from "./layout/AdminLayout";
import { Spinner } from "../shared/components";
import { ADMIN_LOGIN_PATH, LOGIN_PATH } from "../shared/utils/returnTo";

const HomePage = lazy(() =>
  import("../features/home/components/HomePage").then((m) => ({ default: m.HomePage }))
);
const ListingFeed = lazy(() =>
  import("../features/listings/components/ListingFeed").then((m) => ({ default: m.ListingFeed }))
);
const SearchPage = lazy(() =>
  import("../features/search/components/SearchPage").then((m) => ({ default: m.SearchPage }))
);
const ListingDetail = lazy(() =>
  import("../features/listings/components/ListingDetail").then((m) => ({
    default: m.ListingDetail,
  }))
);
const AuthFlow = lazy(() =>
  import("../features/auth/components/AuthFlow").then((m) => ({ default: m.AuthFlow }))
);
const AboutPage = lazy(() =>
  import("../features/about/components/AboutPage").then((m) => ({ default: m.AboutPage }))
);
const ContactPage = lazy(() =>
  import("../features/contact/components/ContactPage").then((m) => ({ default: m.ContactPage }))
);
const AdminLoginPage = lazy(() =>
  import("../features/auth/components/AdminLoginPage").then((m) => ({
    default: m.AdminLoginPage,
  }))
);
const ProfileForm = lazy(() =>
  import("../features/profile/components/ProfileForm").then((m) => ({ default: m.ProfileForm }))
);
const OwnerRequestForm = lazy(() =>
  import("../features/owner-request/components/OwnerRequestForm").then((m) => ({
    default: m.OwnerRequestForm,
  }))
);
const BecomeOwnerPage = lazy(() =>
  import("../features/owner-request/components/BecomeOwnerPage").then((m) => ({
    default: m.BecomeOwnerPage,
  }))
);
const OwnerRequestStatus = lazy(() =>
  import("../features/owner-request/components/OwnerRequestStatus").then((m) => ({
    default: m.OwnerRequestStatus,
  }))
);
const CreateListingPage = lazy(() =>
  import("../features/listings/components/CreateListingPage").then((m) => ({
    default: m.CreateListingPage,
  }))
);
const EditListingPage = lazy(() =>
  import("../features/listings/components/EditListingPage").then((m) => ({
    default: m.EditListingPage,
  }))
);
const ListingPhotosPage = lazy(() =>
  import("../features/listings/components/ListingPhotosPage").then((m) => ({
    default: m.ListingPhotosPage,
  }))
);
const OwnerListings = lazy(() =>
  import("../features/listings/components/OwnerListings").then((m) => ({
    default: m.OwnerListings,
  }))
);
const OwnerRequestQueueList = lazy(() =>
  import("../features/admin/components/OwnerRequestQueueList").then((m) => ({
    default: m.OwnerRequestQueueList,
  }))
);
const OwnerRequestDetail = lazy(() =>
  import("../features/admin/components/OwnerRequestDetail").then((m) => ({
    default: m.OwnerRequestDetail,
  }))
);
const AdminListingsPage = lazy(() =>
  import("../features/admin/components/AdminListingsPage").then((m) => ({
    default: m.AdminListingsPage,
  }))
);
const AdminUsersPage = lazy(() =>
  import("../features/admin/components/AdminUsersPage").then((m) => ({
    default: m.AdminUsersPage,
  }))
);

function withSuspense(Component: ComponentType) {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-16">
          <Spinner size="lg" />
        </div>
      }
    >
      <Component />
    </Suspense>
  );
}

export const router = createBrowserRouter([
  {
    path: "/",
    Component: RootLayout,
    children: [
      { index: true, element: withSuspense(HomePage) },
      { path: "listings", element: withSuspense(ListingFeed) },
      { path: "search", element: withSuspense(SearchPage) },
      { path: "listings/:id", element: withSuspense(ListingDetail) },
      { path: "about", element: withSuspense(AboutPage) },
      { path: "become-owner", element: withSuspense(BecomeOwnerPage) },
      { path: "contact", element: withSuspense(ContactPage) },
      {
        path: "profile",
        element: <RequireAuth>{withSuspense(ProfileForm)}</RequireAuth>,
      },
      {
        path: "owner-request",
        element: <RequireAuth>{withSuspense(OwnerRequestForm)}</RequireAuth>,
      },
      {
        path: "owner-request/status",
        element: <RequireAuth>{withSuspense(OwnerRequestStatus)}</RequireAuth>,
      },
      {
        path: "owner/listings",
        element: (
          <RequireAuth>
            <RequireOwner>{withSuspense(OwnerListings)}</RequireOwner>
          </RequireAuth>
        ),
      },
      {
        path: "owner/listings/new",
        element: (
          <RequireAuth>
            <RequireOwner>{withSuspense(CreateListingPage)}</RequireOwner>
          </RequireAuth>
        ),
      },
      {
        path: "owner/listings/:id/edit",
        element: (
          <RequireAuth>
            <RequireOwner>{withSuspense(EditListingPage)}</RequireOwner>
          </RequireAuth>
        ),
      },
      {
        path: "owner/listings/:id/photos",
        element: (
          <RequireAuth>
            <RequireOwner>{withSuspense(ListingPhotosPage)}</RequireOwner>
          </RequireAuth>
        ),
      },
      // Any address no other route matches, /admin and /login sub-paths included.
      { path: "*", Component: NotFoundPage },
    ],
  },
  {
    path: LOGIN_PATH,
    Component: AuthLayout,
    children: [{ index: true, element: withSuspense(AuthFlow) }],
  },
  {
    path: ADMIN_LOGIN_PATH,
    Component: AuthLayout,
    children: [{ index: true, element: withSuspense(AdminLoginPage) }],
  },
  {
    path: "/admin",
    element: (
      <RequireAuth adminArea>
        <RequireAdmin>
          <AdminLayout />
        </RequireAdmin>
      </RequireAuth>
    ),
    children: [
      { index: true, element: <Navigate to="owner-requests" replace /> },
      { path: "owner-requests", element: withSuspense(OwnerRequestQueueList) },
      { path: "owner-requests/:id", element: withSuspense(OwnerRequestDetail) },
      { path: "listings", element: withSuspense(AdminListingsPage) },
      { path: "users", element: withSuspense(AdminUsersPage) },
    ],
  },
]);
