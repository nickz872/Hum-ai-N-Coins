// TEST HARNESS ONLY. Real PostgreSQL functions behind a minimal local PostgREST transport.
// This file is never imported by the application and provides no deployed reset or debug route.
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
const sql = new PGlite();
await sql.exec(
  "create role anon; create role authenticated; create role service_role; grant usage on schema public to service_role;",
);
await sql.exec(
  await readFile(
    new URL(
      "../../supabase/migrations/202612080001_wallet.sql",
      import.meta.url,
    ),
    "utf8",
  ),
);
const rpcs = {
  consume_login_attempt: ["ip_digest"],
  register_wallet: [
    "display_name",
    "normalized_name",
    "birthday_hash",
    "avatar_color",
  ],
  wallet_snapshot: ["current_id"],
  release_from_treasury: ["admin_id", "amount"],
  send_units: ["from_id", "to_id", "amount"],
};
const server = createServer(async (req, res) => {
  res.setHeader("Content-Type", "application/json");
  const name = req.url?.split("/").pop();
  if (
    req.method !== "POST" ||
    !Object.hasOwn(rpcs, name) ||
    req.headers.apikey !== "local-test-service-role"
  ) {
    res.writeHead(404);
    res.end("{}");
    return;
  }
  try {
    let body = "";
    for await (const chunk of req) body += chunk;
    const data = JSON.parse(body);
    const args = rpcs[name].map((k) => data[k]);
    const result = await sql.query(
      `select public.${name}(${args.map((_, i) => "$" + (i + 1)).join(",")}) as value`,
      args,
    );
    res.end(JSON.stringify(result.rows[0].value ?? null));
  } catch (e) {
    res.writeHead(400);
    res.end(JSON.stringify({ message: e.message, code: e.code || "P0001" }));
  }
});
await new Promise((resolve) => server.listen(54329, "127.0.0.1", resolve));
const next = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "--hostname",
    "127.0.0.1",
    "--port",
    "3100",
  ],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54329",
      SUPABASE_SERVICE_ROLE_KEY: "local-test-service-role",
      SESSION_SECRET: "local-browser-test-secret-only-over-32-characters",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
);
function stop() {
  next.kill("SIGTERM");
  server.close();
  void sql.close().finally(() => process.exit());
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
next.on("exit", () => {
  server.close();
  void sql.close();
});
