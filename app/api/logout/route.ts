import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { sameOrigin, errorResponse } from "@/lib/http";
import { COOKIE_NAME } from "@/lib/session";
export async function POST(request: NextRequest) {
  try {
    sameOrigin(request);
    (await cookies()).delete(COOKIE_NAME);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
