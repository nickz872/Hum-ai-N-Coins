import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { hashSync } from "bcryptjs";
import { INITIAL_TREASURY } from "../lib/units";

let sql: PGlite;
const migration = readFileSync(
  new URL("../supabase/migrations/202612080001_wallet.sql", import.meta.url),
  "utf8",
);
const reset = readFileSync(
  new URL("../supabase/reset.sql", import.meta.url),
  "utf8",
);
const dobHash = hashSync("1990-01-01", 12);
async function create(name: string) {
  const result = await sql.query<{ wallet: { id: string } }>(
    "select public.register_wallet($1,$2,$3,$4) as wallet",
    [name, name.toLowerCase(), dobHash, "#ff2e88"],
  );
  return result.rows[0].wallet.id;
}
async function balance(id: string) {
  return (
    await sql.query<{ balance: string }>(
      "select balance::text from wallets where id=$1",
      [id],
    )
  ).rows[0].balance;
}
async function treasury() {
  return (
    await sql.query<{ balance: string }>("select balance::text from treasury")
  ).rows[0].balance;
}
async function conserved() {
  const { rows } = await sql.query<{ total: string }>(
    "select ((select balance from treasury) + (select coalesce(sum(balance),0) from wallets))::text as total",
  );
  expect(rows[0].total).toBe(INITIAL_TREASURY.toString());
}
async function release(id: string, amount: string) {
  return sql.query("select public.release_from_treasury($1,$2)", [id, amount]);
}
async function send(from: string, to: string, amount: string) {
  return sql.query("select public.send_units($1,$2,$3)", [from, to, amount]);
}
beforeAll(async () => {
  sql = new PGlite();
  await sql.exec(
    "create role anon; create role authenticated; create role service_role; grant usage on schema public to anon, authenticated, service_role;",
  );
  // Simulate Supabase's generous defaults to prove the migration explicitly revokes them.
  await sql.exec(
    "alter default privileges in schema public grant all on tables to anon, authenticated, service_role; alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;",
  );
  await sql.exec(migration);
});
beforeEach(async () => {
  await sql.exec("reset role");
  await sql.exec(reset);
});
afterAll(async () => {
  await sql?.close();
});

describe("first-wallet admin and identity invariants", () => {
  it("makes only the first wallet admin", async () => {
    const first = await create("First Member");
    await create("Second Member");
    await create("Third Member");
    const { rows } = await sql.query<{ id: string }>(
      "select id from wallets where is_admin",
    );
    expect(rows).toEqual([{ id: first }]);
  });
  it("rejects a second person explicitly trying to insert an admin", async () => {
    await create("First Member");
    await expect(
      sql.query(
        "insert into wallets(full_name,name_key,dob_hash,is_admin) values ($1,$2,$3,true)",
        ["Impostor", "impostor", dobHash],
      ),
    ).rejects.toThrow("An admin already exists");
  });
  it("prevents promotion, demotion, and deleting the original admin", async () => {
    const admin = await create("Admin");
    const member = await create("Member");
    await expect(
      sql.query("update wallets set is_admin=true where id=$1", [member]),
    ).rejects.toThrow("permanent");
    await expect(
      sql.query("update wallets set is_admin=false where id=$1", [admin]),
    ).rejects.toThrow("permanent");
    await expect(
      sql.query("delete from wallets where id=$1", [admin]),
    ).rejects.toThrow("cannot be deleted");
  });
  it("requires new wallets to start at zero", async () => {
    await expect(
      sql.query(
        "insert into wallets(full_name,name_key,dob_hash,balance) values ($1,$2,$3,1)",
        ["Mint", "mint", dobHash],
      ),
    ).rejects.toThrow("start at zero");
  });
  it("returns the existing salted hash without creating a duplicate or extra activity", async () => {
    const original = await create("A Member");
    const { rows } = await sql.query<{ w: { id: string; dob_hash: string } }>(
      "select register_wallet($1,$2,$3,$4) as w",
      ["A MEMBER", "a member", hashSync("2000-02-02", 12), "#2b6bff"],
    );
    expect(rows[0].w).toEqual({ id: original, dob_hash: dobHash });
    expect((await sql.query("select * from activity")).rows).toHaveLength(1);
  });
});
describe("atomic treasury releases", () => {
  it("credits every wallet including admin and subtracts amount × count exactly", async () => {
    const admin = await create("Admin");
    const member = await create("Member");
    const amount = "9007199254740993123";
    await release(admin, amount);
    expect(await balance(admin)).toBe(amount);
    expect(await balance(member)).toBe(amount);
    expect(await treasury()).toBe(
      (INITIAL_TREASURY - BigInt(amount) * 2n).toString(),
    );
    expect(
      (await sql.query("select * from activity where type='release'")).rows,
    ).toHaveLength(1);
    await conserved();
  });
  it("rejects insufficient treasury without partial writes", async () => {
    const admin = await create("Admin");
    const member = await create("Member");
    const before = await treasury();
    await expect(release(admin, INITIAL_TREASURY.toString())).rejects.toThrow(
      "Not enough units in the Treasury",
    );
    expect(await treasury()).toBe(before);
    expect(await balance(admin)).toBe("0");
    expect(await balance(member)).toBe("0");
    expect(
      (await sql.query("select * from activity where type='release'")).rows,
    ).toHaveLength(0);
    await conserved();
  });
  it("rejects a non-admin release", async () => {
    await create("Admin");
    const member = await create("Member");
    await expect(release(member, "1")).rejects.toThrow("Only the admin");
    await conserved();
  });
  it.each([
    "0",
    "-1",
    "1.5",
    "NaN",
    "Infinity",
    "10000000000000000000000000000000000000000",
  ])("rejects invalid release amount %s", async (amount) => {
    const admin = await create("Admin");
    await expect(release(admin, amount)).rejects.toThrow("whole number");
    await conserved();
  });
  it("can empty the treasury exactly and never refill it", async () => {
    const admin = await create("Admin");
    await release(admin, INITIAL_TREASURY.toString());
    expect(await treasury()).toBe("0");
    await expect(release(admin, "1")).rejects.toThrow("Not enough");
    await conserved();
  });
});
describe("atomic member transfers", () => {
  it("moves a large exact integer and writes one activity", async () => {
    const admin = await create("Admin");
    const member = await create("Member");
    await release(admin, "9999999999999999999");
    await send(admin, member, "9007199254740993123");
    expect(await balance(admin)).toBe("992800745259006876");
    expect(await balance(member)).toBe("19007199254740993122");
    expect(
      (await sql.query("select * from activity where type='send'")).rows,
    ).toHaveLength(1);
    await conserved();
  });
  it("rejects insufficient balance without changing either wallet or activity", async () => {
    const admin = await create("Admin");
    const member = await create("Member");
    await release(admin, "10");
    await expect(send(admin, member, "11")).rejects.toThrow(
      "Not enough units in your wallet",
    );
    expect(await balance(admin)).toBe("10");
    expect(await balance(member)).toBe("10");
    expect(
      (await sql.query("select * from activity where type='send'")).rows,
    ).toHaveLength(0);
    await conserved();
  });
  it("rejects self-transfers and missing recipients", async () => {
    const admin = await create("Admin");
    await release(admin, "10");
    await expect(send(admin, admin, "1")).rejects.toThrow(
      "Choose another member",
    );
    await expect(
      send(admin, "00000000-0000-0000-0000-000000000000", "1"),
    ).rejects.toThrow("Recipient wallet");
    await conserved();
  });
  it.each(["0", "-2", "0.1", "NaN", "Infinity"])(
    "rejects invalid send amount %s",
    async (amount) => {
      const admin = await create("Admin");
      const member = await create("Member");
      await expect(send(admin, member, amount)).rejects.toThrow("whole number");
      await conserved();
    },
  );
  it("does not allow the same balance to be spent twice", async () => {
    const admin = await create("Admin");
    const member = await create("Member");
    await release(admin, "10");
    const results = await Promise.allSettled([
      send(admin, member, "10"),
      send(admin, member, "10"),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    await conserved();
  });
});
describe("server-only access and safe snapshots", () => {
  it.each(["anon", "authenticated"])(
    "denies all table reads and RPC access to %s",
    async (role) => {
      const admin = await create("Admin");
      await sql.exec(`set role ${role}`);
      for (const table of ["treasury", "wallets", "activity", "login_attempts"])
        await expect(sql.query(`select * from ${table}`)).rejects.toThrow(
          "permission denied",
        );
      await expect(release(admin, "1")).rejects.toThrow("permission denied");
      await expect(
        sql.query("select wallet_snapshot($1)", [admin]),
      ).rejects.toThrow("permission denied");
      await expect(
        sql.query("select register_wallet($1,$2,$3,$4)", [
          "Name",
          "name",
          dobHash,
          "#ff2e88",
        ]),
      ).rejects.toThrow("permission denied");
    },
  );
  it("denies direct service-role balance changes while permitting approved functions", async () => {
    const admin = await create("Admin");
    await sql.exec("set role service_role");
    await expect(
      sql.query("update treasury set balance=balance+1"),
    ).rejects.toThrow("permission denied");
    await expect(
      sql.query("update wallets set balance=balance+1"),
    ).rejects.toThrow("permission denied");
    await expect(sql.query("truncate wallets cascade")).rejects.toThrow(
      "permission denied",
    );
    await release(admin, "1");
  });
  it("sends all unit amounts as strings, hides hashes, and hides treasury from members", async () => {
    const admin = await create("Admin");
    const member = await create("Member");
    await release(admin, "9007199254740993123");
    const { rows } = await sql.query<{
      s: {
        treasury: string | null;
        wallets: { balance: string }[];
        activity: { amount: string }[];
      };
    }>("select wallet_snapshot($1) as s", [member]);
    expect(rows[0].s.treasury).toBeNull();
    expect(rows[0].s.wallets[0].balance).toBe("9007199254740993123");
    expect(rows[0].s.activity.every((a) => typeof a.amount === "string")).toBe(
      true,
    );
    expect(JSON.stringify(rows)).not.toContain("dob_hash");
    expect(JSON.stringify(rows)).not.toContain(dobHash);
    const adminSnapshot = await sql.query<{ s: { treasury: string } }>(
      "select wallet_snapshot($1) as s",
      [admin],
    );
    expect(typeof adminSnapshot.rows[0].s.treasury).toBe("string");
  });
  it("allows ten login attempts, blocks eleven, and resets after fifteen minutes", async () => {
    const digest = "a".repeat(64);
    for (let i = 0; i < 10; i++)
      expect(
        (
          await sql.query<{ r: { allowed: boolean } }>(
            "select consume_login_attempt($1) as r",
            [digest],
          )
        ).rows[0].r.allowed,
      ).toBe(true);
    expect(
      (
        await sql.query<{ r: { allowed: boolean } }>(
          "select consume_login_attempt($1) as r",
          [digest],
        )
      ).rows[0].r.allowed,
    ).toBe(false);
    await sql.query(
      "update login_attempts set started_at=clock_timestamp()-interval '16 minutes'",
    );
    expect(
      (
        await sql.query<{ r: { allowed: boolean } }>(
          "select consume_login_attempt($1) as r",
          [digest],
        )
      ).rows[0].r.allowed,
    ).toBe(true);
  });
  it("resets all data and makes the next wallet the first admin for a fresh test", async () => {
    const admin = await create("Admin");
    await release(admin, "100");
    await sql.exec(reset);
    expect(await treasury()).toBe(INITIAL_TREASURY.toString());
    expect((await sql.query("select * from wallets")).rows).toHaveLength(0);
    const next = await create("New First");
    expect(
      (
        await sql.query<{ is_admin: boolean }>(
          "select is_admin from wallets where id=$1",
          [next],
        )
      ).rows[0].is_admin,
    ).toBe(true);
  });
});
