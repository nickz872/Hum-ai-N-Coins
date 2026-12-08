import { afterEach, expect, it, vi } from "vitest";
const rpc = vi.hoisted(() => vi.fn());
vi.mock("../lib/db", () => ({ db: () => ({ rpc }) }));
import { GET } from "../app/api/health/route";

afterEach(() => {
  rpc.mockReset();
  vi.unstubAllEnvs();
});

it("checks the real RPC without returning wallet data or secrets", async () => {
  vi.stubEnv(
    "SESSION_SECRET",
    "test-only-session-signing-secret-over-32-characters",
  );
  rpc.mockResolvedValue({ data: null, error: null });
  const response = await GET();
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    status: "ok",
    database: "connected",
    playUnitsOnly: true,
  });
  expect(rpc).toHaveBeenCalledWith("wallet_snapshot", {
    current_id: "00000000-0000-0000-0000-000000000000",
  });
  expect(response.headers.get("Cache-Control")).toContain("no-store");
});

it("fails closed when session signing is not configured", async () => {
  vi.stubEnv("SESSION_SECRET", "short");
  const response = await GET();
  expect(response.status).toBe(503);
  expect(rpc).not.toHaveBeenCalled();
});

it("does not leak provider errors when the database is unavailable", async () => {
  vi.stubEnv(
    "SESSION_SECRET",
    "test-only-session-signing-secret-over-32-characters",
  );
  rpc.mockResolvedValue({
    data: null,
    error: { message: "private provider detail" },
  });
  const response = await GET();
  expect(response.status).toBe(503);
  expect(await response.text()).not.toContain("private provider detail");
});
