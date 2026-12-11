"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { browserSupportsWebAuthn, startRegistration } from "@simplewebauthn/browser";

const json = { "content-type": "application/json" };

export function AddPasskey() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function add() {
    setMsg(null);
    if (!browserSupportsWebAuthn()) return setMsg({ ok: false, text: "This browser doesn't support passkeys." });
    setBusy(true);
    try {
      const res = await fetch("/api/passkey/register/options", { method: "POST", headers: json, body: "{}" });
      const start = await res.json();
      if (!res.ok) throw new Error(start.error ?? "Couldn't start. Please try again.");
      const answer = await startRegistration({ optionsJSON: start.options });
      const done = await fetch("/api/passkey/register/verify", {
        method: "POST", headers: json, body: JSON.stringify({ challengeId: start.challengeId, response: answer, name: name || "Passkey" }),
      });
      const out = await done.json();
      if (!done.ok) throw new Error(out.error ?? "The passkey could not be saved.");
      setName("");
      setMsg({ ok: true, text: "Passkey added. Next time, tap “Sign in with a passkey”." });
      router.refresh();
    } catch (err) {
      const e = err as Error;
      setMsg({ ok: false, text: e.name === "NotAllowedError" ? "Cancelled." : e.name === "InvalidStateError" ? "This device already has a passkey for your account." : e.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <label className="block text-sm font-medium">
        Name it (so you can tell your devices apart)
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="e.g. My phone"
          className="mt-1 block min-h-12 w-full rounded-md border border-border bg-surface px-4 text-base" />
      </label>
      <button type="button" onClick={add} disabled={busy}
        className="min-h-12 rounded-pill bg-primary px-5 font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-60">
        {busy ? "Waiting for your device…" : "Add a passkey"}
      </button>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-md p-3 text-sm ${msg.ok ? "bg-success/10 text-success" : "bg-danger/10 text-danger"}`}>{msg.text}</p>}
    </div>
  );
}
