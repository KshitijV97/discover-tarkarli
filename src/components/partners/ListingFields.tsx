import type { ReactNode } from "react";
import { Field } from "@/components/ui/Field";
import type { ApplicationField, ApplicationForm, FieldErrors } from "@/lib/partner-application";

/** Form fields shared by the Partner application and the listing editor, so both ask the same way. */

const box = "block w-full rounded-md border bg-surface px-3.5 text-base focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

interface Props { initial: ApplicationForm; errors: FieldErrors }

export const textField = (initial: ApplicationForm, errors: FieldErrors) =>
  function text(name: ApplicationField, label: string, extra: Partial<Parameters<typeof Field>[0]> = {}) {
    return <Field label={label} name={name} defaultValue={initial[name] ?? ""} error={errors[name]} {...extra} />;
  };

export function MapsField({ initial, errors }: Props) {
  return textField(initial, errors)("mapsUrl", "Google Maps link (optional)", { type: "url", inputMode: "url", hint: "In Google Maps, open your place, tap Share, then copy the link." });
}

export function ContactFields({ initial, errors }: Props) {
  const text = textField(initial, errors);
  return (
    <>
      {text("phoneWhatsapp", "WhatsApp number", { type: "tel", autoComplete: "tel", hint: "Shown to guests as a WhatsApp button." })}
      {text("phoneCall", "Number for calls (optional)", { type: "tel", hint: "Shown to guests as a Call button." })}
    </>
  );
}

export function PriceField({ initial, errors, stay }: Props & { stay: boolean }) {
  return textField(initial, errors)("priceFrom", stay ? "Lowest price per night in ₹ (optional)" : "Prices start from ₹ (optional)", { inputMode: "decimal", hint: "Leave it empty to show “Ask for rates”." });
}

/** Everything guests read. The editor shows the price on its own, at the top. */
export function GuestCopyFields({ initial, errors, stay, price = true }: Props & { stay: boolean; price?: boolean }) {
  const text = textField(initial, errors);
  const area = (name: ApplicationField, label: string, rows: number, hint?: string, maxLength?: number) =>
    <TextArea name={name} label={label} rows={rows} hint={hint} maxLength={maxLength} value={initial[name]} error={errors[name]} />;
  return (
    <Section title="What guests will read">
      {text("tagline", "One line about it", { maxLength: 90, placeholder: "e.g. Family homestay with home-cooked fish thali" })}
      {area("summary", "Short description", 3, "2 or 3 sentences, 40 to 400 characters.", 400)}
      {area("body", "More details (optional)", 6, "Anything else guests ask about.", 2000)}
      {area("highlights", "Highlights (optional)", 4, "One per line, up to 6. For example: Walk to the beach.")}
      {stay && (
        <>
          {text("roomCount", "Number of rooms (optional)", { inputMode: "numeric" })}
          <Select name="ac" label="Air conditioning (optional)" defaultValue={initial.ac ?? ""} error={errors.ac}
            options={[{ value: "", label: "Not saying" }, { value: "ac", label: "All rooms AC" }, { value: "non_ac", label: "Non-AC" }, { value: "mixed", label: "Some AC, some non-AC" }]} />
        </>
      )}
      {price && <PriceField initial={initial} errors={errors} stay={stay} />}
    </Section>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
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

export function Select({ name, label, options, value, defaultValue, onChange, error }: { name: string; label: string; options: { value: string; label: string }[]; value?: string; defaultValue?: string; onChange?: (v: string) => void; error?: string }) {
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
