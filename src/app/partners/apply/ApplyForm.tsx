"use client";

import { useState, type ReactNode } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { PARTNER_TYPES, type ApplicationField, type ApplicationForm } from "@/lib/partner-application";
import { applyAction } from "./actions";

const box = "block w-full rounded-md border bg-surface px-3.5 text-base focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

export function ApplyForm({ initial, contactName }: { initial: ApplicationForm; contactName: string }) {
  const [state, action] = useFormState(applyAction, undefined);
  const [type, setType] = useState(initial.partnerType ?? "stay");
  const err = state?.fields ?? {};
  const text = (name: ApplicationField, label: string, extra: Partial<Parameters<typeof Field>[0]> = {}) =>
    <Field label={label} name={name} defaultValue={initial[name] ?? ""} error={err[name]} {...extra} />;
  const area = (name: ApplicationField, label: string, rows: number, hint?: string, maxLength?: number) =>
    <TextArea name={name} label={label} rows={rows} hint={hint} maxLength={maxLength} value={initial[name]} error={err[name]} />;

  return (
    <form action={action} noValidate aria-label="Partner application" className="space-y-10">
      <Section title="Your business">
        {text("businessName", "Business name", { maxLength: 80, hint: "As guests know it." })}
        <Select name="partnerType" label="What kind of business is it?" value={type} onChange={setType} error={err.partnerType} options={PARTNER_TYPES} />
        {text("area", "Village or area", { maxLength: 60, placeholder: "e.g. Tarkarli, Devbag, Malvan" })}
        {text("address", "Address (optional)", { maxLength: 300, autoComplete: "street-address" })}
        {text("mapsUrl", "Google Maps link (optional)", { type: "url", inputMode: "url", hint: "In Google Maps, open your place, tap Share, then copy the link." })}
      </Section>
      <Section title="How guests reach you">
        {text("contactName", "Your name", { maxLength: 80, autoComplete: "name", defaultValue: initial.contactName ?? contactName, hint: "Only we see this." })}
        {text("phoneWhatsapp", "WhatsApp number", { type: "tel", autoComplete: "tel", hint: "Shown to guests as a WhatsApp button." })}
        {text("phoneCall", "Number for calls (optional)", { type: "tel", hint: "Shown to guests as a Call button." })}
      </Section>
      <Section title="What guests will read">
        {text("tagline", "One line about it", { maxLength: 90, placeholder: "e.g. Family homestay with home-cooked fish thali" })}
        {area("summary", "Short description", 3, "2 or 3 sentences, 40 to 400 characters.", 400)}
        {area("body", "More details (optional)", 6, "Anything else guests ask about.", 2000)}
        {area("highlights", "Highlights (optional)", 4, "One per line, up to 6. For example: Walk to the beach.")}
        {type === "stay" && (
          <>
            {text("roomCount", "Number of rooms (optional)", { inputMode: "numeric" })}
            <Select name="ac" label="Air conditioning (optional)" defaultValue={initial.ac ?? ""} error={err.ac}
              options={[{ value: "", label: "Not saying" }, { value: "ac", label: "All rooms AC" }, { value: "non_ac", label: "Non-AC" }, { value: "mixed", label: "Some AC, some non-AC" }]} />
          </>
        )}
        {text("priceFrom", type === "stay" ? "Lowest price per night in ₹ (optional)" : "Prices start from ₹ (optional)", { inputMode: "decimal", hint: "Leave it empty to show “Ask for rates”." })}
      </Section>
      <label className="flex min-h-11 items-start gap-3 text-sm">
        <input type="checkbox" name="confirm" value="yes" className="mt-0.5 h-5 w-5 shrink-0" />
        I run this business or have permission to list it, and the details above can be shown publicly (except my name).
      </label>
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

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <fieldset className="space-y-5"><legend className="mb-4 text-xl font-semibold">{title}</legend>{children}</fieldset>;
}

function Note({ error, hint }: { error?: string; hint?: string }) {
  return error ? <p className="mt-1 text-sm text-danger">{error}</p> : hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null;
}

function TextArea({ name, label, rows, hint, maxLength, value, error }: { name: string; label: string; rows: number; hint?: string; maxLength?: number; value?: string; error?: string }) {
  return (
    <div>
      <label htmlFor={name} className="mb-1.5 block text-sm font-medium">{label}</label>
      <textarea id={name} name={name} rows={rows} maxLength={maxLength} defaultValue={value ?? ""} aria-invalid={!!error} className={`${box} py-3 ${error ? "border-danger" : "border-border"}`} />
      <Note error={error} hint={hint} />
    </div>
  );
}

function Select({ name, label, options, value, defaultValue, onChange, error }: { name: string; label: string; options: { value: string; label: string }[]; value?: string; defaultValue?: string; onChange?: (v: string) => void; error?: string }) {
  return (
    <div>
      <label htmlFor={name} className="mb-1.5 block text-sm font-medium">{label}</label>
      <select id={name} name={name} value={value} defaultValue={defaultValue} onChange={onChange && ((e) => onChange(e.target.value))} aria-invalid={!!error} className={`${box} h-12 ${error ? "border-danger" : "border-border"}`}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <Note error={error} />
    </div>
  );
}
