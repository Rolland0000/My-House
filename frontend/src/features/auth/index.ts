export { AuthProvider } from "./AuthContext";
export type { AuthStatus, AuthContextValue } from "./AuthContext";

// AuthFlow and AdminLoginPage are deliberately not re-exported: router.tsx lazy-loads them by path,
// and a static re-export here would pull it into the eager bundle.

export { OwnerActivationModal } from "./components/OwnerActivationModal";
export { isSuspendedSignOut, SUSPENDED_SIGN_OUT_STATE } from "./suspendedSignOut";

export { useAuth } from "./hooks/useAuth";
export { useLeaveSession } from "./hooks/useLeaveSession";
export { useAdminLogin } from "./hooks/useAdminLogin";
export { useOtpRequest } from "./hooks/useOtpRequest";
export { useOtpVerify } from "./hooks/useOtpVerify";
export { useResumePendingSignIn } from "./hooks/useResumePendingSignIn";
export { useRegister } from "./hooks/useRegister";

export {
  requestOtp,
  verifyOtp,
  registerAccount,
  adminLogin,
  refreshSession,
  logout,
  type OtpVerifyToken,
  type RegisterPayload,
} from "./api";
