import { NextResponse, type NextRequest } from "next/server";
import { safeEqual } from "@/lib/hmac";
import { parseInbound, verifySignature } from "@/lib/whatsapp/inbound";
import { parseStatuses } from "@/lib/whatsapp/statuses";
import { recordDeliveryUpdates } from "@/lib/server/whatsapp-send";
import { saveInboundMessages } from "@/lib/server/whatsapp-repo";

export const dynamic = "force-dynamic";

/** Meta calls this once, when the webhook is connected in the app dashboard (field: messages). */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const expected = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;
  if (!expected || q.get("hub.mode") !== "subscribe" || !safeEqual(q.get("hub.verify_token") ?? "", expected)) {
    return new NextResponse("Forbidden", { status: 403 });
  }
  return new NextResponse(q.get("hub.challenge") ?? "", { headers: { "Content-Type": "text/plain" } });
}

/**
 * Guests' WhatsApp messages, and delivery updates for ours (plan 16 S1, S2). Meta resends for up to 36 hours unless it gets a 200, so
 * only a failed save answers 500; signed content we have no use for is accepted and dropped.
 */
export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (!verifySignature(raw, req.headers.get("x-hub-signature-256"), process.env.WHATSAPP_APP_SECRET)) {
    return NextResponse.json({ error: "invalid signature" }, { status: 400 });
  }
  let body: unknown = null;
  try { body = JSON.parse(raw); } catch { /* signed but not JSON: nothing to save */ }
  try {
    await saveInboundMessages(parseInbound(body, (reason) => console.warn(`[whatsapp webhook] skipped a message, ${reason}`)));
    await recordDeliveryUpdates(parseStatuses(body));
    return NextResponse.json({ ok: true });
  } catch (err) {
    // Not the whole error: Postgres can quote the failing row, which holds what the guest wrote.
    const { code, message } = err as { code?: string; message?: string };
    console.error("[whatsapp webhook]", code ?? "", message ?? "");
    return NextResponse.json({ error: "processing failed" }, { status: 500 });
  }
}
