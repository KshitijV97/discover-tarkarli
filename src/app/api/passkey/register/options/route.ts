import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { errorResponse } from "@/lib/server/http";
import { loadAccess } from "@/lib/server/platform-staff-auth";
import { hasConsole } from "@/lib/auth/access";
import { registrationOptions, requestOrigin, sameOriginJson } from "@/lib/server/passkeys";

export const dynamic = "force-dynamic";
// 400/401/403 below are answered inline: errorResponse() maps service errors, and these are request checks before any service runs.

const Body = z.object({ other: z.boolean().default(false) });

/** Start adding a passkey to the signed-in account (staff, Partner members and platform admins). */
export async function POST(req: Request) {
  if (!sameOriginJson(req)) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  try {
    const session = await auth();
    const access = session?.user?.id ? await loadAccess(session.user.id) : null;
    if (!access) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
    if (!hasConsole(access)) return NextResponse.json({ error: "Passkeys are for staff and Partner accounts." }, { status: 403 });
    const { other } = Body.parse(await req.json());
    return NextResponse.json(await registrationOptions(access, requestOrigin(req), other), { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}
