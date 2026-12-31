import { ApiError } from "../../shared/api/client";
import { MAX_IMAGE_SIZE_BYTES, MAX_PHOTOS_PER_LISTING } from "../../shared/api/constants";
import { imageFileProblem, type ImageFileProblem } from "../../shared/utils/imageFileCheck";

export const MAX_IMAGE_SIZE_MB = MAX_IMAGE_SIZE_BYTES / (1024 * 1024);

/** Each problem has its message under `listings:photos.problems`. */
export type PhotoUploadProblem =
  ImageFileProblem | "rejected" | "quota" | "listingGone" | "generic";

export interface PhotoSelectionPlan {
  rejected: { file: File; problem: ImageFileProblem }[];
  toUpload: File[];
  skippedCount: number;
}

export function freePhotoSlots(photoCount: number, inFlightCount: number): number {
  return Math.max(0, MAX_PHOTOS_PER_LISTING - photoCount - inFlightCount);
}

/** Rejected files don't take a slot; valid ones fill the free slots in selection order. */
export function planPhotoSelection(files: File[], freeSlots: number): PhotoSelectionPlan {
  const rejected: PhotoSelectionPlan["rejected"] = [];
  const valid: File[] = [];
  for (const file of files) {
    const problem = imageFileProblem(file);
    if (problem) rejected.push({ file, problem });
    else valid.push(file);
  }
  const toUpload = valid.slice(0, freeSlots);
  return { rejected, toUpload, skippedCount: valid.length - toUpload.length };
}

/** The 413 is matched on status: nginx can answer it without the JSON error body. */
export function photoUploadProblem(error: unknown): PhotoUploadProblem {
  if (!(error instanceof ApiError)) return "generic";
  if (error.status === 413) return "size";
  if (error.code === "INVALID_FILE") return "rejected";
  if (error.code === "MEDIA_QUOTA_EXCEEDED") return "quota";
  if (error.status === 404) return "listingGone";
  return "generic";
}

export function isCoverRequiredError(error: unknown): boolean {
  return error instanceof ApiError && error.code === "COVER_PHOTO_REQUIRED";
}

export function isMediaOrderConflict(error: unknown): boolean {
  return error instanceof ApiError && error.code === "MEDIA_ORDER_CONFLICT";
}
