import { SignJWT, jwtVerify } from "jose";
export const SESSION_SECONDS = 60 * 60 * 24 * 7;
function secretKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32)
    throw new Error(
      "Wallet setup is incomplete. Set SESSION_SECRET to at least 32 random characters.",
    );
  return new TextEncoder().encode(secret);
}
export async function signSession(walletId: string): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(walletId)
    .setIssuer("humanitarian-treasury-wallet")
    .setAudience("wallet")
    .setIssuedAt()
    .setExpirationTime(`${SESSION_SECONDS}s`)
    .sign(secretKey());
}
export async function verifySession(token: string): Promise<string | null> {
  const key = secretKey();
  try {
    const { payload } = await jwtVerify(token, key, {
      algorithms: ["HS256"],
      issuer: "humanitarian-treasury-wallet",
      audience: "wallet",
    });
    return typeof payload.sub === "string" &&
      /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(payload.sub)
      ? payload.sub
      : null;
  } catch {
    return null;
  }
}
