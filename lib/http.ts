import "server-only";
import { NextRequest, NextResponse } from "next/server";
export class HttpError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export function sameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  // NextURL normalizes loopback IPs to localhost. Preserve the request's real Host
  // so same-origin local requests work while scheme, hostname and port still match.
  const expected = `${request.nextUrl.protocol}//${request.headers.get("host") || request.nextUrl.host}`;
  if (!origin || origin !== expected)
    throw new HttpError("Please refresh this page and try again.", 403);
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    throw new HttpError("Send a JSON request.", 415);
}
export async function readBody(
  request: NextRequest,
): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > 4096)
    throw new HttpError("That request is too large.", 413);
  try {
    const body = JSON.parse(text);
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new Error();
    return body;
  } catch {
    throw new HttpError("Please check the form and try again.");
  }
}
export function errorResponse(error: unknown) {
  if (error instanceof HttpError)
    return NextResponse.json(
      { error: error.message },
      { status: error.status },
    );
  // Do not log bodies, birthdays, hashes, keys, or provider errors.
  return NextResponse.json(
    {
      error:
        "The wallet service is unavailable. Check your setup or try again shortly.",
    },
    { status: 503 },
  );
}
const databaseMessages = [
  "Only the admin can release units.",
  "Not enough units in the Treasury.",
  "Not enough units in your wallet.",
  "Choose another member.",
  "Recipient wallet was not found.",
  "Enter a whole number greater than zero (up to 40 digits).",
];
export function databaseError(message: string) {
  return new HttpError(
    databaseMessages.includes(message)
      ? message
      : "That action could not be completed. Please refresh and try again.",
    400,
  );
}
