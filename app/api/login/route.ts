import { createHmac, randomInt } from "node:crypto";
import { isIP } from "node:net";
import { compare, hash } from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sameOrigin, readBody, HttpError, errorResponse } from "@/lib/http";
import { normalizeName, validateDob } from "@/lib/identity";
import { setSession } from "@/lib/session";
import { COLORS } from "@/lib/units";
export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  try {
    sameOrigin(request);
    const secret = process.env.SESSION_SECRET;
    if (!secret || secret.length < 32)
      throw new Error("Missing session secret");
    // Vercel overwrites x-vercel-forwarded-for at its edge. Do not trust arbitrary client IP headers in production.
    const candidate =
      process.env.VERCEL === "1"
        ? request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim()
        : "127.0.0.1";
    const ip = candidate && isIP(candidate) ? candidate : "unknown";
    const ipDigest = createHmac("sha256", secret).update(ip).digest("hex");
    const supabase = db();
    const { data: limit, error: limitError } = await supabase.rpc(
      "consume_login_attempt",
      { ip_digest: ipDigest },
    );
    if (limitError || !limit) throw new Error("Rate limiter unavailable");
    if (!limit.allowed)
      return NextResponse.json(
        { error: "Too many attempts. Please try again in 15 minutes." },
        { status: 429, headers: { "Retry-After": String(limit.retry_after) } },
      );
    const body = await readBody(request);
    let fullName: string, nameKey: string, birthday: string;
    try {
      ({ fullName, nameKey } = normalizeName(body.fullName));
      birthday = validateDob(body.dob);
    } catch (e) {
      throw new HttpError((e as Error).message);
    }
    const birthdayHash = await hash(birthday, 12);
    const { data: wallet, error } = await supabase.rpc("register_wallet", {
      display_name: fullName,
      normalized_name: nameKey,
      birthday_hash: birthdayHash,
      avatar_color: COLORS[randomInt(COLORS.length)],
    });
    if (error || !wallet) throw new Error("Registration unavailable");
    if (!(await compare(birthday, wallet.dob_hash)))
      throw new HttpError(
        "That name is already registered with a different date of birth.",
        409,
      );
    await setSession(wallet.id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
