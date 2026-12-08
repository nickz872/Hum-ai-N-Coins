import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/session";
import { errorResponse, HttpError } from "@/lib/http";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const id = await getSession();
    if (!id) throw new HttpError("Please enter your wallet to continue.", 401);
    const { data, error } = await db().rpc("wallet_snapshot", {
      current_id: id,
    });
    if (error) throw new Error("Snapshot unavailable");
    if (!data) throw new HttpError("Please enter your wallet again.", 401);
    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store, private" },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
