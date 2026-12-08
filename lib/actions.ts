import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { db } from "./db";
import { getSession } from "./session";
import {
  sameOrigin,
  readBody,
  errorResponse,
  HttpError,
  databaseError,
} from "./http";
import { parseUnits } from "./units";
export async function handleAction(
  request: NextRequest,
  action: "release" | "send",
) {
  try {
    sameOrigin(request);
    const id = await getSession();
    if (!id) throw new HttpError("Please enter your wallet to continue.", 401);
    const body = await readBody(request);
    let amount: string;
    try {
      amount = parseUnits(body.amount).toString();
    } catch (e) {
      throw new HttpError((e as Error).message);
    }
    let params: Record<string, string> = { admin_id: id, amount };
    if (action === "send") {
      if (
        typeof body.toId !== "string" ||
        !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(body.toId)
      )
        throw new HttpError("Choose a member to send units to.");
      params = { from_id: id, to_id: body.toId, amount };
    }
    const { error } = await db().rpc(
      action === "send" ? "send_units" : "release_from_treasury",
      params,
    );
    if (error) throw databaseError(error.message);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
