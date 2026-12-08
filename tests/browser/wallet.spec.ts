import { test, expect, type Page } from "@playwright/test";
import type { Snapshot } from "../../lib/types";
import { DISCLAIMER } from "../../lib/units";

async function login(page: Page, name: string, dob: string) {
  await page.goto("/");
  await expect(page.getByText(DISCLAIMER, { exact: true })).toBeVisible();
  await page.getByLabel("Full name", { exact: true }).fill(name);
  await page.getByLabel("Date of birth", { exact: true }).fill(dob);
  await page.getByRole("button", { name: "Enter wallet" }).click();
}
test("full browser flow: salted DOB login, shared release, transfer, mismatch, sessions, and authorization", async ({
  browser,
}) => {
  const adminContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    ignoreHTTPSErrors: false,
  });
  const memberContext = await browser.newContext({
    viewport: { width: 360, height: 800 },
  });
  const health = await adminContext.request.get("/api/health");
  expect(health.status()).toBe(200);
  expect((await health.json()).database).toBe("connected");
  const admin = await adminContext.newPage();
  const member = await memberContext.newPage();
  await login(admin, "  Nick   Example  ", "1990-01-01");
  await expect(
    admin.getByText("Humanitarian Treasury", { exact: true }),
  ).toBeVisible();
  await expect(admin.getByRole("status")).toHaveText("Wallet opened.");
  await expect(
    admin.getByText("39,000,000,000,000,000,000,005", { exact: true }),
  ).toBeVisible();
  const cookie = (await adminContext.cookies()).find(
    (c) => c.name === "htw_session",
  );
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe("Strict");
  expect(cookie?.secure).toBe(true);
  await login(member, "Avery Example", "1995-06-15");
  await expect(member.getByText("Your available balance")).toBeVisible();
  await expect(
    member.getByRole("heading", { name: "Release from the Treasury" }),
  ).toHaveCount(0);
  await admin.getByRole("button", { name: "100", exact: true }).click();
  await expect(admin.locator("#release-preview")).toContainText(
    "Each of 2 wallets gets 100 units.",
    { timeout: 12_000 },
  );
  await admin.getByRole("button", { name: "Release to everyone" }).click();
  await expect(admin.getByRole("status")).toContainText("Units released");
  await admin
    .getByLabel("To someone in the community")
    .selectOption({ label: "Avery Example" });
  await admin.getByLabel("How many play units?").fill("25");
  await admin.getByRole("button", { name: "Send units", exact: true }).click();
  await expect(admin.locator(".personal-number")).toHaveText("75");
  await expect(member.locator(".personal-number")).toHaveText("125", {
    timeout: 12_000,
  });
  await expect(member.getByText(DISCLAIMER)).toBeVisible();
  // A forged actor_id from the browser is ignored; identity comes only from the signed cookie.
  const denied = await memberContext.request.post("/api/release", {
    headers: { Origin: "http://127.0.0.1:3100" },
    data: { admin_id: "fake", amount: "1" },
  });
  expect(denied.status()).toBe(400);
  expect((await denied.json()).error).toContain("Only the admin");
  const csrf = await adminContext.request.post("/api/send", {
    headers: { Origin: "https://other.example" },
    data: { amount: "1" },
  });
  expect(csrf.status()).toBe(403);
  const unsafe = await adminContext.request.post("/api/release", {
    headers: { Origin: "http://127.0.0.1:3100" },
    data: { amount: 9007199254740991 },
  });
  expect(unsafe.status()).toBe(400);
  await admin.getByLabel("How many play units?").fill("76");
  await admin.getByRole("button", { name: "Send units", exact: true }).click();
  await expect(admin.locator("#send-error")).toContainText(
    "Not enough units in your wallet",
  );
  await admin.getByRole("button", { name: "Sign out" }).click();
  await expect(admin.getByLabel("Full name", { exact: true })).toBeVisible();
  await expect(admin.getByRole("status")).toHaveText("Signed out.");
  await login(admin, "NICK EXAMPLE", "2000-01-01");
  await expect(admin.locator("#login-error")).toHaveText(
    "That name is already registered with a different date of birth.",
  );
  await admin.getByLabel("Date of birth", { exact: true }).fill("1990-01-01");
  await admin.getByRole("button", { name: "Enter wallet" }).click();
  await expect(admin.locator(".personal-number")).toHaveText("75");
  await adminContext.close();
  await memberContext.close();
});

const sample: Snapshot = {
  me: "a",
  treasury: "39000000000000000000005",
  wallets: [
    {
      id: "a",
      full_name: "Nick Example",
      balance: "9999999999999999999999999999999999999999",
      is_admin: true,
      color: "#ff2e88",
      created_at: "2026-12-08T10:00:00Z",
    },
    {
      id: "b",
      full_name: "Avery Example",
      balance: "100",
      is_admin: false,
      color: "#2b6bff",
      created_at: "2026-12-08T10:01:00Z",
    },
  ],
  activity: [
    {
      id: "event",
      type: "release",
      actor_id: "a",
      target_id: null,
      amount: "9999999999999999999999999999999999999999",
      text: "Nick Example released units to all 2 wallets.",
      created_at: "2026-12-08T10:02:00Z",
    },
  ],
};
for (const width of [360, 390, 1440])
  test(`layout at ${width}px: long balances, dark mode, and reduced motion`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route("**/api/wallet", (route) =>
      route.fulfill({ json: sample }),
    );
    await page.goto("/");
    await expect(page.locator(".personal-number")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.getByRole("button", { name: "Toggle dark mode" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.emulateMedia({ reducedMotion: "reduce" });
    expect(
      await page
        .getByRole("button", { name: "Release to everyone" })
        .evaluate((el) => getComputedStyle(el).transitionDuration),
    ).toBe("0s");
  });
test("member view has no treasury or release controls", async ({ page }) => {
  await page.route("**/api/wallet", (route) =>
    route.fulfill({ json: { ...sample, me: "b", treasury: null } }),
  );
  await page.goto("/");
  await expect(page.locator(".personal-number")).toHaveText("100");
  await expect(page.locator(".treasury-card")).toHaveCount(0);
  await expect(page.locator(".release-panel")).toHaveCount(0);
});
