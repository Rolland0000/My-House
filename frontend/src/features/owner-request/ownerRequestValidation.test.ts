import { describe, expect, it } from "vitest";
import { ApiError } from "../../shared/api/client";
import { MAX_ID_IMAGE_SIZE_BYTES, MAX_ID_PDF_SIZE_BYTES } from "../../shared/api/constants";
import { preCheckImage, preCheckPdf, serverProblem } from "./ownerRequestValidation";

function file(bytes: number, type: string, name = "document"): File {
  return new File([new Uint8Array(bytes)], name, { type });
}

describe("preCheckImage", () => {
  it("accepts a valid image under the size limit", () => {
    expect(preCheckImage(file(1024, "image/jpeg"))).toBeNull();
  });

  it("rejects an unsupported MIME type", () => {
    expect(preCheckImage(file(1024, "application/pdf"))).toBe("imageFormat");
  });

  it("rejects a file over the size limit", () => {
    expect(preCheckImage(file(MAX_ID_IMAGE_SIZE_BYTES + 1, "image/png"))).toBe("imageSize");
  });
});

describe("preCheckPdf", () => {
  it("accepts a valid PDF under the size limit", () => {
    expect(preCheckPdf(file(1024, "application/pdf"))).toBeNull();
  });

  it("rejects a non-PDF file", () => {
    expect(preCheckPdf(file(1024, "image/jpeg"))).toBe("pdfFormat");
  });

  it("rejects a file over the size limit", () => {
    expect(preCheckPdf(file(MAX_ID_PDF_SIZE_BYTES + 1, "application/pdf"))).toBe("pdfSize");
  });
});

describe("serverProblem", () => {
  it("falls back to the generic problem for a non-ApiError", () => {
    expect(serverProblem(new Error("network down"))).toBe("generic");
  });

  it.each([
    ["OWNER_REQUEST_ALREADY_PENDING", 409, "alreadyPending"],
    ["INVALID_DOCUMENT", 422, "invalidDocument"],
    ["PAYLOAD_TOO_LARGE", 413, "tooLarge"],
    ["INVALID_FILE", 422, "invalidFile"],
    ["BAD_REQUEST", 400, "badRequest"],
  ] as const)("maps %s to %s", (code, status, problem) => {
    expect(serverProblem(new ApiError(status, code, "raw"))).toBe(problem);
  });

  it("never surfaces the server's raw text for an unmapped code", () => {
    expect(serverProblem(new ApiError(500, "INTERNAL_ERROR", "raw backend text"))).toBe("generic");
  });
});
