import { ApiError } from "../../shared/api/client";
import { imageFileProblem } from "../../shared/utils/imageFileCheck";

/** Each problem has its message under `profile:avatar.errors`. */
export type AvatarProblem = "format" | "size" | "rejected" | "unreadable" | "generic";

/** The server can still reject a file that passes here; see `serverProblem`. */
export function preCheck(file: File): AvatarProblem | null {
  return imageFileProblem(file);
}

/** One problem per backend error code (`shared/errors.rs`); unmapped codes
 *  get the generic one, never the server's raw text. */
export function serverProblem(error: unknown): AvatarProblem {
  if (!(error instanceof ApiError)) return "generic";
  if (error.code === "PAYLOAD_TOO_LARGE") return "size";
  if (error.code === "INVALID_FILE") return "rejected";
  if (error.code === "BAD_REQUEST") return "unreadable";
  return "generic";
}
