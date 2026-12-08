import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// This checks the real database RPC without creating wallets or exposing data.
// A nil UUID has no wallet; a successful null response verifies the migration,
// database connection, and service-role function grant together.
export async function GET() {
  try {
    if ((process.env.SESSION_SECRET?.length ?? 0) < 32) {
      throw new Error("Session signing is not configured");
    }
    const { error } = await db().rpc("wallet_snapshot", {
      current_id: "00000000-0000-0000-0000-000000000000",
    });
    if (error) throw new Error("Database readiness check failed");
    return NextResponse.json(
      { status: "ok", database: "connected", playUnitsOnly: true },
      { headers: { "Cache-Control": "no-store, private" } },
    );
  } catch {
    return NextResponse.json(
      { status: "not_ready", database: "unavailable", playUnitsOnly: true },
      { status: 503, headers: { "Cache-Control": "no-store, private" } },
    );
  }
}
