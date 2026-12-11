import { NextResponse } from "next/server";
import { z } from "zod";
import type { RegistrationResponseJSON } from "@simplewebauthn/server";
import { auth } from "@/auth";
import { errorResponse } from "@/lib/server/http";
import { finishRegistration, PasskeyError, sameOriginJson } from "@/lib/server/passkeys";

export const dynamic = "force-dynamic";
// 400/401/403 below are answered inline: errorResponse() maps service errors, and these are request checks before any service runs.

const Body = z.object({
  challengeId: z.string().uuid(),
  name: z.string().max(60).default("Passkey"),
  response: z.object({ id: z.string(), rawId: z.string(), type: z.literal("public-key"), response: z.object({}).passthrough() }).passthrough(),
});

/** Finish adding a passkey: verify the browser's answer against the stored challenge and save the key. */
export async function POST(req: Request) {
  if (!sameOriginJson(req)) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  try {
    const session = await auth();
    if (!session?.user?.id) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
    const body = Body.parse(await req.json());
    // Outer shape checked here; SimpleWebAuthn checks the rest.
    await finishRegistration(session.user.id, body.challengeId, body.response as unknown as RegistrationResponseJSON, body.name);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof PasskeyError) return NextResponse.json({ error: err.message }, { status: 400 });
    return errorResponse(err);
  }
}
