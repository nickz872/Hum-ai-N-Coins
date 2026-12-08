import { afterEach, describe, expect, it, vi } from "vitest";
import { parseUnits, formatUnits } from "../lib/units";
import { normalizeName, validateDob } from "../lib/identity";
import { signSession, verifySession } from "../lib/tokens";
afterEach(() => {
  vi.unstubAllEnvs();
});
describe("exact unit inputs", () => {
  it("round-trips an amount beyond the safe Number range", () => {
    expect(parseUnits("39000000000000000000005")).toBe(
      39000000000000000000005n,
    );
    expect(formatUnits("39000000000000000000005")).toBe(
      "39,000,000,000,000,000,000,005",
    );
  });
  it.each([1, 1.5, null, "", "0", "-1", "1.5", "1e9", "1,000", "9".repeat(41)])(
    "rejects unsafe or invalid input %s",
    (input) => {
      expect(() => parseUnits(input)).toThrow("whole number");
    },
  );
});
describe("name and birthday validation", () => {
  it("trims, collapses spaces, and lowercases matching names", () => {
    expect(normalizeName("  Nick   Zapater  ")).toEqual({
      fullName: "Nick Zapater",
      nameKey: "nick zapater",
    });
  });
  it.each([
    "2025-02-29",
    "2024-02-31",
    "1990-13-01",
    "1899-01-01",
    "2999-01-01",
    "not-a-date",
  ])("rejects invalid birth date %s", (value) =>
    expect(() => validateDob(value)).toThrow("valid date"),
  );
  it("allows a valid leap day", () =>
    expect(validateDob("2000-02-29")).toBe("2000-02-29"));
});
describe("signed sessions", () => {
  const id = "0cf6e98e-f49e-43f7-96e4-b733ff4c782b";
  it("verifies an authentic wallet session and rejects tampering", async () => {
    vi.stubEnv(
      "SESSION_SECRET",
      "test-only-session-secret-with-over-32-characters",
    );
    const token = await signSession(id);
    expect(await verifySession(token)).toBe(id);
    const parts = token.split(".");
    parts[1] = Buffer.from(
      JSON.stringify({ sub: "some-other-wallet" }),
    ).toString("base64url");
    expect(await verifySession(parts.join("."))).toBeNull();
  });
  it("rejects expired sessions", async () => {
    vi.stubEnv(
      "SESSION_SECRET",
      "test-only-session-secret-with-over-32-characters",
    );
    vi.useFakeTimers();
    try {
      const token = await signSession(id);
      vi.advanceTimersByTime(8 * 24 * 60 * 60 * 1000);
      expect(await verifySession(token)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
  it("refuses a weak or missing session secret", async () => {
    vi.stubEnv("SESSION_SECRET", "short");
    await expect(signSession(id)).rejects.toThrow("32 random characters");
  });
});
