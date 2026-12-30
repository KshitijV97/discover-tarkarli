"use client";

import { useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { normalizePhone } from "@/lib/booking/rules";
import { shareOnWhatsApp } from "@/lib/auth/invite";
import { inviteAction } from "./actions";

const select = "block h-12 w-full rounded-md border border-border bg-surface px-3.5 text-base";

export function InviteForm({ partners }: { partners: { slug: string; name: string }[] }) {
  const [state, action] = useFormState(inviteAction, undefined);
  const [role, setRole] = useState("owner");
  return (
    <div className="space-y-5">
      <form action={action} aria-label="Invite someone" className="grid gap-4 md:grid-cols-2">
        <Field label="Email" name="email" type="email" required autoComplete="off" />
        <Field label="Name (optional)" name="name" maxLength={80} autoComplete="off" />
        <div>
          <label htmlFor="invite-role" className="mb-1.5 block text-sm font-medium">What they can do</label>
          <select id="invite-role" name="role" value={role} onChange={(e) => setRole(e.target.value)} className={select}>
            <option value="owner">Partner owner: everything at one Partner</option>
            <option value="staff">Staff: day-to-day bookings at one Partner</option>
            <option value="platform">Platform admin: everything, everywhere</option>
          </select>
        </div>
        {role !== "platform" && (
          <div>
            <label htmlFor="invite-partner" className="mb-1.5 block text-sm font-medium">Partner</label>
            <select id="invite-partner" name="partner" required className={select}>
              {partners.map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}
            </select>
          </div>
        )}
        <div className="md:col-span-2"><Submit /></div>
      </form>
      {state && !state.ok && <p role="alert" className="rounded-md bg-danger/10 p-3 text-sm text-danger">{state.error}</p>}
      {state?.ok && <InviteResult key={state.link} {...state} />}
    </div>
  );
}

function InviteResult({ email, link, message, emailed }: { email: string; link: string; message: string; emailed: "sent" | "failed" | "off" }) {
  const [copied, setCopied] = useState(false);
  // Kept here, not in the form: each new link starts with no number, so it can never open the last person's chat. Never sent or saved.
  const [phone, setPhone] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
    } catch {
      setCopied(false); // clipboard blocked: the link below can be selected by hand
    }
  }
  return (
    <div role="status" className="space-y-3 rounded-card border border-border bg-surface-muted p-4">
      <p className="font-semibold">Setup link ready for {email}</p>
      <p className="text-sm text-muted">
        {emailed === "sent" ? "We emailed it to them. You can also send it yourself." : emailed === "failed" ? "The email could not be sent, so please send it yourself." : "Send it to them yourself."}
        {" "}It works once, for 24 hours, and won&apos;t be shown again. Anyone who has it can set up this account.
      </p>
      <p data-testid="invite-link" className="select-all break-all rounded-md border border-border bg-surface p-3 font-mono text-xs">{link}</p>
      <div className="max-w-sm"><Field label="WhatsApp number (optional)" id="invite-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="off" hint="Opens their chat with the invite typed in. We don't save it." /></div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={copy}>{copied ? "Copied" : "Copy message"}</Button>
        <a href={shareOnWhatsApp(message, phone)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-pill border border-border bg-surface px-5 text-sm font-semibold hover:bg-surface-muted">{normalizePhone(phone) ? "Send on WhatsApp" : "Share on WhatsApp"}</a>
      </div>
    </div>
  );
}

function Submit() {
  const { pending } = useFormStatus();
  return <Button type="submit" disabled={pending}>{pending ? "Creating…" : "Create invite"}</Button>;
}
