import { ApiError } from "../../shared/api/client";
import {
  ACCEPTED_ID_IMAGE_TYPES,
  ACCEPTED_ID_PDF_TYPE,
  MAX_ID_IMAGE_SIZE_BYTES,
  MAX_ID_PDF_SIZE_BYTES,
} from "../../shared/api/constants";

/** Each problem has its message under `ownerRequest:form.documentErrors`. */
export type DocumentProblem = "imageFormat" | "imageSize" | "pdfFormat" | "pdfSize";

/** Each problem has its message under `ownerRequest:form.submitErrors`. */
export type SubmitProblem =
  "alreadyPending" | "invalidDocument" | "tooLarge" | "invalidFile" | "badRequest" | "generic";

/** Pre-checks that spare an obviously doomed round-trip. The server re-runs
 *  both on the actual bytes, so a file that slips through here still gets
 *  rejected — see `serverProblem`. */
export function preCheckImage(file: File): DocumentProblem | null {
  if (!ACCEPTED_ID_IMAGE_TYPES.includes(file.type)) return "imageFormat";
  if (file.size > MAX_ID_IMAGE_SIZE_BYTES) return "imageSize";
  return null;
}

export function preCheckPdf(file: File): DocumentProblem | null {
  if (!ACCEPTED_ID_PDF_TYPE.includes(file.type)) return "pdfFormat";
  if (file.size > MAX_ID_PDF_SIZE_BYTES) return "pdfSize";
  return null;
}

/** One problem per backend error code (`shared/errors.rs`); unmapped codes
 *  get the generic one, never the server's raw text. */
export function serverProblem(error: unknown): SubmitProblem {
  if (!(error instanceof ApiError)) return "generic";
  if (error.code === "OWNER_REQUEST_ALREADY_PENDING") return "alreadyPending";
  if (error.code === "INVALID_DOCUMENT") return "invalidDocument";
  if (error.code === "PAYLOAD_TOO_LARGE") return "tooLarge";
  if (error.code === "INVALID_FILE") return "invalidFile";
  if (error.code === "BAD_REQUEST") return "badRequest";
  return "generic";
}
