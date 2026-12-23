"use client";

import { useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { Button } from "@/components/ui/Button";
import { ContactFields, GuestCopyFields, MapsField, Section, Select, textField } from "@/components/partners/ListingFields";
import { privacy } from "@/content/privacy";
import { PARTNER_TYPES, type ApplicationForm } from "@/lib/partner-application";
import { applyAction } from "./actions";

export function ApplyForm({ initial, contactName }: { initial: ApplicationForm; contactName: string }) {
  const [state, action] = useFormState(applyAction, undefined);
  const [type, setType] = useState(initial.partnerType ?? "stay");
  const err = state?.fields ?? {};
  const text = textField(initial, err);

  return (
    <form action={action} noValidate aria-label="Partner application" className="space-y-10">
      <Section title="Your business">
        {text("businessName", "Business name", { maxLength: 80, hint: "As guests know it." })}
        <Select name="partnerType" label="What kind of business is it?" value={type} onChange={setType} error={err.partnerType} options={PARTNER_TYPES} />
        {text("area", "Village or area", { maxLength: 60, placeholder: "e.g. Tarkarli, Devbag, Malvan" })}
        {text("address", "Address (optional)", { maxLength: 300, autoComplete: "street-address" })}
        <MapsField initial={initial} errors={err} />
      </Section>
      <Section title="How guests reach you">
        {text("contactName", "Your name", { maxLength: 80, autoComplete: "name", defaultValue: initial.contactName ?? contactName, hint: "Only we see this." })}
        <ContactFields initial={initial} errors={err} />
      </Section>
      <GuestCopyFields initial={initial} errors={err} stay={type === "stay"} />
      <label className="flex min-h-11 items-start gap-3 text-sm">
        <input type="checkbox" name="confirm" value="yes" className="mt-0.5 h-5 w-5 shrink-0" />
        I run this business or have permission to list it, and the details above can be shown publicly (except my name).
      </label>
      <a href={privacy.path} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline">{privacy.title}</a>
      {state?.error && <p role="alert" className="rounded-md bg-danger/10 p-3 text-sm text-danger">{state.error}{state.fields ? " What you typed is saved." : ""}</p>}
      {state?.saved && <p role="status" className="rounded-md bg-success/10 p-3 text-sm text-success">Saved. You can come back and finish any time.</p>}
      <Buttons />
    </form>
  );
}

function Buttons() {
  const { pending } = useFormStatus();
  return (
    <div className="flex flex-wrap gap-3">
      <Button type="submit" name="intent" value="submit" disabled={pending}>{pending ? "Saving…" : "Send application"}</Button>
      <Button type="submit" name="intent" value="save" variant="outline" disabled={pending}>Save for later</Button>
    </div>
  );
}
