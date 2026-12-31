import { describe, expect, it } from "vitest";
import { clearPendingOtp, OTP_TTL_MS, readPendingOtp, savePendingOtp } from "./pendingOtp";

function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => void items.delete(key),
    setItem: (key, value) => void items.set(key, value),
  };
}

const NOW = 1_000_000;

describe("pendingOtp", () => {
  it("returns the address while the code is valid", () => {
    const storage = memoryStorage();
    savePendingOtp("a@example.cm", NOW, storage);
    expect(readPendingOtp(NOW + OTP_TTL_MS - 1, storage)).toBe("a@example.cm");
  });

  it("stores only the address and its expiry", () => {
    const storage = memoryStorage();
    savePendingOtp("a@example.cm", NOW, storage);
    expect(JSON.parse(storage.getItem(storage.key(0)!)!)).toEqual({
      email: "a@example.cm",
      expiresAt: NOW + OTP_TTL_MS,
    });
  });

  it("erases the entry once the code has expired", () => {
    const storage = memoryStorage();
    savePendingOtp("a@example.cm", NOW, storage);
    expect(readPendingOtp(NOW + OTP_TTL_MS, storage)).toBeNull();
    expect(storage.length).toBe(0);
  });

  it("erases a malformed entry", () => {
    const storage = memoryStorage();
    storage.setItem("mh.pendingOtp", "{not json");
    expect(readPendingOtp(NOW, storage)).toBeNull();
    expect(storage.length).toBe(0);
  });

  it("clears the entry", () => {
    const storage = memoryStorage();
    savePendingOtp("a@example.cm", NOW, storage);
    clearPendingOtp(storage);
    expect(readPendingOtp(NOW, storage)).toBeNull();
  });

  it("survives a storage that throws", () => {
    const blocked = {
      ...memoryStorage(),
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(() => savePendingOtp("a@example.cm", NOW, blocked)).not.toThrow();
    expect(readPendingOtp(NOW, blocked)).toBeNull();
  });
});
