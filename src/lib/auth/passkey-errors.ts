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
      ? "No passkey was used. If you haven't added one on this device yet, sign in another way first, then add a passkey from your account page."
      : "Cancelled. No passkey was added.";
  }
  if (action === "add" && e.name === "InvalidStateError") return "This device already has a passkey for your account.";
  return e.message || (action === "sign-in" ? "Passkey sign-in failed." : "The passkey could not be saved.");
}
