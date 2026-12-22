"use client";

import { useFormState, useFormStatus } from "react-dom";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { decideAction } from "./actions";

export interface ReviewItem { id: string; submittedAt: string; title: string; sub: string; facts: [string, string][]; whatsapp: string | null }

/** One form state for the whole list, so the outcome stays on screen after the decided card is gone. */
export function ReviewList({ items }: { items: ReviewItem[] }) {
  const [state, action] = useFormState(decideAction, undefined);
  return (
    <div className="space-y-6">
      {state && <p role={state.ok ? "status" : "alert"} className={`rounded-md p-3 text-sm ${state.ok ? "bg-success/10 text-success" : "bg-danger/10 text-danger"}`}>{state.ok ? state.text : state.error}</p>}
      {items.length === 0 && <p className="rounded-card border border-dashed border-border p-8 text-center text-muted">No applications waiting.</p>}
      {items.map((a) => (
        <Card key={a.id + a.submittedAt} className="p-5" data-testid="application">
          <h2 className="text-xl font-semibold">{a.title}</h2>
          <p className="text-sm text-muted">{a.sub}</p>
          <dl className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-[10rem_1fr]">
            {a.facts.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-sm font-medium text-muted">{k}</dt>
                <dd className="whitespace-pre-line break-words text-sm">{v}</dd>
              </div>
            ))}
          </dl>
          {a.whatsapp && <a href={a.whatsapp} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex min-h-11 items-center rounded-pill border border-border px-5 text-sm font-semibold hover:bg-surface-muted">Message them on WhatsApp</a>}
          <form action={action} className="mt-5 space-y-3 border-t border-border pt-5">
            <input type="hidden" name="id" value={a.id} />
            <input type="hidden" name="submittedAt" value={a.submittedAt} />
            <label htmlFor={`note-${a.id}`} className="block text-sm font-medium">Note to the applicant (needed to ask for changes or decline)</label>
            <textarea id={`note-${a.id}`} name="note" rows={3} maxLength={1000} className="block w-full rounded-md border border-border bg-surface px-3.5 py-3 text-base" />
            <Buttons />
          </form>
        </Card>
      ))}
    </div>
  );
}

function Buttons() {
  const { pending } = useFormStatus();
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="submit" name="decision" value="approve" disabled={pending}>Approve and publish</Button>
      <Button type="submit" name="decision" value="changes" variant="outline" disabled={pending}>Ask for changes</Button>
      <Button type="submit" name="decision" value="decline" variant="outline" disabled={pending}>Decline</Button>
    </div>
  );
}
