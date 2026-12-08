import "server-only";
import { cookies } from "next/headers";
import { SESSION_SECONDS, signSession, verifySession } from "./tokens";
export const COOKIE_NAME = "htw_session";
export async function getSession(): Promise<string | null> {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  return token ? verifySession(token) : null;
}
export async function setSession(walletId: string) {
  const token = await signSession(walletId);
  (await cookies()).set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
}
