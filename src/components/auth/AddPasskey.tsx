"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { browserSupportsWebAuthn, platformAuthenticatorIsAvailable, startRegistration } from "@simplewebauthn/browser";
import { deviceName } from "@/lib/auth/device-name";
import { passkeyErrorText } from "@/lib/auth/passkey-errors";

const json = { "content-type": "application/json" };

/** Turns on fingerprint or face sign-in for this device; a phone or security key is the second choice. */
export function AddPasskey() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [here, setHere] = useState<boolean | null>(null); // can this browser use the device's own sensor or screen lock?

  useEffect(() => {
    platformAuthenticatorIsAvailable().then(setHere, () => setHere(false));
  }, []);

  async function add(other: boolean) {
    setMsg(null);
    if (!browserSupportsWebAuthn()) return setMsg({ ok: false, text: "This browser doesn't support fingerprint sign-in. Try Safari or Chrome." });
    setBusy(true);
    try {
      const res = await fetch("/api/passkey/register/options", { method: "POST", headers: json, body: JSON.stringify({ other }) });
      const start = await res.json();
      if (!res.ok) throw new Error(start.error ?? "Couldn't start. Please try again.");
      const answer = await startRegistration({ optionsJSON: start.options });
      const name = other ? "Another device or security key" : deviceName(navigator.userAgent, navigator.maxTouchPoints);
      const done = await fetch("/api/passkey/register/verify", {
        method: "POST", headers: json, body: JSON.stringify({ challengeId: start.challengeId, response: answer, name }),
      });
      const out = await done.json();
      if (!done.ok) throw new Error(out.error ?? "It could not be saved. Please try again.");
      setMsg({ ok: true, text: "Done. Next time, choose “Sign in with fingerprint or face”." });
      router.refresh();
    } catch (err) {
      setMsg({ ok: false, text: passkeyErrorText(err, "add") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      {here === false && (
        <p className="text-sm text-muted">This browser can&apos;t use a fingerprint, face or screen lock here. Open this page in Safari or Chrome on a device that has one set up.</p>
      )}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
        {here !== false && (
          <button type="button" onClick={() => add(false)} disabled={busy || here === null}
            className="min-h-11 rounded-pill border border-border bg-surface px-5 text-sm font-semibold transition hover:bg-surface-muted disabled:opacity-60">
            {busy ? "Waiting for your device…" : "Use fingerprint or face on this device"}
          </button>
        )}
        <button type="button" onClick={() => add(true)} disabled={busy} className="min-h-11 text-sm text-muted underline disabled:opacity-60">
          Use another phone or a security key
        </button>
      </div>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-md p-3 text-sm ${msg.ok ? "bg-success/10 text-success" : "bg-danger/10 text-danger"}`}>{msg.text}</p>}
    </div>
  );
}
