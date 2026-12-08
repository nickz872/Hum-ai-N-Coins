import { readFile } from "node:fs/promises";
import pg from "pg";
if (!process.argv.includes("--confirm-test-reset")) {
  console.error(
    "This deletes ALL wallets and activity. For a test database only: npm run db:reset -- --confirm-test-reset",
  );
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error(
    "Set DATABASE_URL to your TEST database owner connection string.",
  );
  process.exit(1);
}
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
try {
  await client.connect();
  await client.query(
    await readFile(new URL("../supabase/reset.sql", import.meta.url), "utf8"),
  );
  console.log(
    "Test reset complete. Treasury restored; all wallets, activity, and login limits cleared. The next new wallet becomes admin.",
  );
} catch {
  console.error(
    "Reset failed. Check your test database owner connection and migration. Connection details were not logged.",
  );
  process.exitCode = 1;
} finally {
  await client.end();
}
