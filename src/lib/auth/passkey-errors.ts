/**
 * Plain-English passkey errors (pure). The browser reports "you cancelled", "it timed out" and "you have no
 * passkey for this site" as one NotAllowedError, on purpose. Password-manager extensions that take over the
 * passkey prompt sometimes keep the text but lose the name, so the text is checked too.
 */
export function passkeyErrorText(err: unknown, action: "sign-in" | "add"): string {
  const e = (err ?? {}) as { name?: string; message?: string };
  const refused = e.name === "NotAllowedError" || /timed out or was not allowed/i.test(e.message ?? "");
  if (refused) {
    return action === "sign-in"
      ? "Not signed in. If you haven't turned on fingerprint sign-in on this device yet, sign in another way first, then turn it on from your account page."
      : "Cancelled. Nothing was added.";
  }
  if (action === "add" && e.name === "InvalidStateError") return "Fingerprint sign-in is already on for this device.";
  return e.message || (action === "sign-in" ? "Fingerprint sign-in failed." : "It could not be saved. Please try again.");
}
