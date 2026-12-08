// Read-only production smoke check. Never signs in or changes live wallet data.
const input = process.argv[2];
let origin;
try {
  const parsed = new URL(input);
  if (
    parsed.protocol !== "https:" ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash
  )
    throw new Error();
  origin = parsed.origin;
} catch {
  console.error(
    "Usage: npm run check:production -- https://your-wallet.vercel.app",
  );
  process.exit(1);
}

try {
  const page = await fetch(origin, {
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (
    !page.ok ||
    !(await page.text()).includes("Humanitarian Treasury Wallet")
  ) {
    throw new Error(
      "The wallet page did not load. Check deployment protection and the production domain.",
    );
  }
  const health = await fetch(`${origin}/api/health`, {
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!health.ok || (await health.json()).status !== "ok") {
    throw new Error(
      "The production database is not ready. Check the migration and server environment variables.",
    );
  }
  const wallet = await fetch(`${origin}/api/wallet`, {
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (wallet.status !== 401)
    throw new Error("The wallet endpoint did not require a signed-in session.");
  console.log(
    "Production checks passed: wallet page, database readiness, and signed-session requirement.",
  );
} catch (error) {
  console.error(
    error instanceof Error ? error.message : "Production checks failed.",
  );
  process.exitCode = 1;
}
