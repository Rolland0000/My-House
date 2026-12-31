import { describe, expect, it } from "vitest";
import { ApiError } from "../../shared/api/client";
import { MAX_IMAGE_SIZE_BYTES } from "../../shared/api/constants";
import { preCheck, serverProblem } from "./avatarValidation";

function file(bytes: number, type = "image/png"): File {
  return new File([new Uint8Array(bytes)], "avatar.png", { type });
}

describe("preCheck", () => {
  it("returns no problem for a valid image", () => {
    expect(preCheck(file(1024, "image/jpeg"))).toBeNull();
  });

  it("flags an unsupported format", () => {
    expect(preCheck(file(1024, "image/gif"))).toBe("format");
  });

  it("flags a file over the size limit", () => {
    expect(preCheck(file(MAX_IMAGE_SIZE_BYTES + 1))).toBe("size");
  });
});

describe("serverProblem", () => {
  it("falls back to the generic problem for a non-ApiError", () => {
    expect(serverProblem(new Error("network down"))).toBe("generic");
  });

  it("maps PAYLOAD_TOO_LARGE to the size problem", () => {
    expect(serverProblem(new ApiError(413, "PAYLOAD_TOO_LARGE", "Payload too large"))).toBe("size");
  });

  it("maps INVALID_FILE to the rejected problem", () => {
    expect(serverProblem(new ApiError(400, "INVALID_FILE", "Invalid file"))).toBe("rejected");
  });

  it("maps BAD_REQUEST to the unreadable-file problem", () => {
    expect(serverProblem(new ApiError(400, "BAD_REQUEST", "Bad request"))).toBe("unreadable");
  });

  it("never surfaces the server's raw text for an unmapped code", () => {
    expect(serverProblem(new ApiError(500, "INTERNAL_ERROR", "raw backend text"))).toBe("generic");
  });
});
