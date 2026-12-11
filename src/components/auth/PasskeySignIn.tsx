"use client";

import { useState } from "react";
import { browserSupportsWebAuthn, startAuthentication } from "@simplewebauthn/browser";
import { signInWithPasskey } from "./actions";

export function PasskeySignIn({ callbackUrl }: { callbackUrl: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function go() {
    setError(null);
    if (!browserSupportsWebAuthn()) return setError("This browser doesn't support passkeys. Use your authenticator code instead.");
    setBusy(true);
    try {
      const res = await fetch("/api/passkey/login/options", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      if (!res.ok) throw new Error("Couldn't start passkey sign-in. Please try again.");
      const { challengeId, options } = await res.json();
      const answer = await startAuthentication({ optionsJSON: options });
      const result = await signInWithPasskey(challengeId, JSON.stringify(answer), callbackUrl);
      if (result?.error) setError(result.error);
    } catch (err) {
      const e = err as Error;
      setError(e.name === "NotAllowedError" ? "Passkey sign-in was cancelled." : e.message || "Passkey sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button type="button" onClick={go} disabled={busy}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-pill border border-border bg-surface px-5 font-semibold shadow-card transition hover:-translate-y-0.5 hover:shadow-raised disabled:opacity-60">
        <span aria-hidden>🔑</span> {busy ? "Waiting for your passkey…" : "Sign in with a passkey"}
      </button>
      {error && <p role="alert" className="mt-3 rounded-md bg-danger/10 p-3 text-sm text-danger">{error}</p>}
    </div>
  );
}
