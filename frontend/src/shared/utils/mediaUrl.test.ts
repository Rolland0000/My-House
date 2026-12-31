import { describe, expect, it } from "vitest";
import { cardImageUrl, isDisplayableMediaUrl, isRemoteMediaUrl } from "./mediaUrl";

describe("isRemoteMediaUrl", () => {
  it("accepts http and https URLs", () => {
    expect(isRemoteMediaUrl("http://example.com/a.jpg")).toBe(true);
    expect(isRemoteMediaUrl("https://example.com/a.jpg")).toBe(true);
  });

  it("rejects a javascript: URL", () => {
    expect(isRemoteMediaUrl("javascript:alert(1)")).toBe(false);
  });

  it("rejects a data: URL", () => {
    expect(isRemoteMediaUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
  });

  it("rejects a blob: URL", () => {
    expect(isRemoteMediaUrl("blob:http://example.com/uuid")).toBe(false);
  });

  it("accepts a root-relative path", () => {
    expect(isRemoteMediaUrl("/media/avatars/a.jpg")).toBe(true);
  });

  it("rejects a protocol-relative URL", () => {
    expect(isRemoteMediaUrl("//evil.example.com/a.jpg")).toBe(false);
  });

  it("rejects a backslash-leading URL", () => {
    expect(isRemoteMediaUrl("/\\evil.example.com/a.jpg")).toBe(false);
  });
});

describe("isDisplayableMediaUrl", () => {
  it("accepts http, https, and blob URLs", () => {
    expect(isDisplayableMediaUrl("http://example.com/a.jpg")).toBe(true);
    expect(isDisplayableMediaUrl("https://example.com/a.jpg")).toBe(true);
    expect(isDisplayableMediaUrl("blob:http://example.com/uuid")).toBe(true);
  });

  it("rejects a javascript: URL", () => {
    expect(isDisplayableMediaUrl("javascript:alert(1)")).toBe(false);
  });

  it("rejects a data: URL", () => {
    expect(isDisplayableMediaUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
  });

  it("accepts a root-relative path", () => {
    expect(isDisplayableMediaUrl("/media/avatars/a.jpg")).toBe(true);
  });

  it("rejects a protocol-relative URL", () => {
    expect(isDisplayableMediaUrl("//evil.example.com/a.jpg")).toBe(false);
  });
});

describe("cardImageUrl", () => {
  it("prefers the card version", () => {
    expect(cardImageUrl("/media/card.webp", "/media/full.webp")).toBe("/media/card.webp");
  });

  it("falls back to the original when the card version is missing or unsafe", () => {
    expect(cardImageUrl(null, "/media/full.webp")).toBe("/media/full.webp");
    expect(cardImageUrl("javascript:alert(1)", "/media/full.webp")).toBe("/media/full.webp");
  });

  it("returns null when neither is displayable", () => {
    expect(cardImageUrl(undefined, null)).toBeNull();
    expect(cardImageUrl(null, "data:image/png;base64,AA")).toBeNull();
  });
});
