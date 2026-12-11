import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/server/http";
import { loginOptions, requestOrigin, sameOriginJson } from "@/lib/server/passkeys";
import { StaffAuthError } from "@/lib/server/platform-staff-auth";

export const dynamic = "force-dynamic";
// 400/401/403 below are answered inline: errorResponse() maps service errors, and these are request checks before any service runs.

/** Start a passkey sign-in: a one-time challenge for this site. The answer goes to the `passkey` Auth.js provider. */
export async function POST(req: Request) {
  if (!sameOriginJson(req)) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  try {
    return NextResponse.json(await loginOptions(requestOrigin(req)), { headers: { "cache-control": "no-store" } });
  } catch (err) {
    if (err instanceof StaffAuthError) return NextResponse.json({ error: err.message }, { status: 429 });
    return errorResponse(err);
  }
}
