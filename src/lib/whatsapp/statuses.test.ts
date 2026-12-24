import { describe, expect, it } from "vitest";
import { parseStatuses } from "./statuses";

/** Shaped like Meta's documented status webhooks. */
const payload = (...statuses: unknown[]) => ({
  entry: [{ id: "1", changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { phone_number_id: "106" }, statuses } }] }],
});
const st = (status: string, extra: object = {}) => ({ id: "wamid.X", status, timestamp: "1749416383", recipient_id: "919876543210", ...extra });
const at = new Date("2025-06-08T20:59:43Z");

describe("parseStatuses", () => {
  it("TC-WAA-37 read and played imply delivered, because Meta may skip the delivered update", () => {
    const got = parseStatuses(payload(st("delivered", { biz_opaque_callback_data: "ref-1" }), st("read"), st("played")));
    expect(got).toEqual([
      { phoneNumberId: "106", messageId: "wamid.X", reference: "ref-1", outcome: "delivered", at },
      { phoneNumberId: "106", messageId: "wamid.X", reference: null, outcome: "delivered", at },
      { phoneNumberId: "106", messageId: "wamid.X", reference: null, outcome: "delivered", at },
    ]);
  });

  it("TC-WAA-37 keeps failures, and ignores sent, unknown statuses, guests' messages and junk", () => {
    expect(parseStatuses(payload(st("failed", { errors: [{ code: 131049 }] }), st("sent"), st("new_one"), null, { status: "read" })))
      .toEqual([expect.objectContaining({ outcome: "failed" })]);
    for (const junk of [null, 7, {}, { entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: "1" }, messages: [] } }] }] }]) {
      expect(parseStatuses(junk)).toEqual([]);
    }
  });
});
