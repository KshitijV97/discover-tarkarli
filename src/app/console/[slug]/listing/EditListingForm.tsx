"use client";

import Link from "next/link";
import { useFormState, useFormStatus } from "react-dom";
import { ContactFields, GuestCopyFields, MapsField, PriceField, Section, textField } from "@/components/partners/ListingFields";
import { Button } from "@/components/ui/Button";
import type { ApplicationForm } from "@/lib/partner-application";
import { saveListingAction } from "./actions";

interface Props { slug: string; version: string; initial: ApplicationForm; stay: boolean; publicPath: string | null }

export function EditListingForm({ slug, version, initial, stay, publicPath }: Props) {
  const [state, action] = useFormState(saveListingAction, undefined);
  const errors = state?.fields ?? {};
  return (
    <form action={action} noValidate aria-label="Edit listing" className="mt-8 space-y-10">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="version" value={version} />
      <Section title="Rates"><PriceField initial={initial} errors={errors} stay={stay} /></Section>
      <GuestCopyFields initial={initial} errors={errors} stay={stay} price={false} />
      <Section title="How guests reach you">
        <ContactFields initial={initial} errors={errors} />
        {textField(initial, errors)("area", "Village or area", { maxLength: 60 })}
        <MapsField initial={initial} errors={errors} />
      </Section>
      {/* Stays in reach of the thumb while scrolling a long form. */}
      <div className="sticky bottom-0 -mx-4 space-y-3 border-t border-border bg-background px-4 py-3">
        {state?.error && <p role="alert" className="rounded-md bg-danger/10 p-3 text-sm text-danger">{state.error}</p>}
        {state?.saved && <p role="status" className="rounded-md bg-success/10 p-3 text-sm text-success">Saved. {publicPath && <Link href={publicPath} className="font-semibold underline">See your public page</Link>}</p>}
        <SaveButton />
      </div>
    </form>
  );
}

function SaveButton() {
  const { pending } = useFormStatus();
  return <Button type="submit" block disabled={pending}>{pending ? "Saving…" : "Save changes"}</Button>;
}
