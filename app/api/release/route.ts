import { NextRequest } from "next/server";
import { handleAction } from "@/lib/actions";
export async function POST(request: NextRequest) {
  return handleAction(request, "release");
}
