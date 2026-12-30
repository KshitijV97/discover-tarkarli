import type { Faq } from "@/lib/structured-data";
import { faqLd } from "@/lib/structured-data";
import { JsonLd } from "./JsonLd";

/** Questions with their answers in the open, so people and search engines read the same words. */
export function FaqList({ faqs }: { faqs: readonly Faq[] }) {
  return (
    <>
      <JsonLd data={faqLd(faqs)} />
      <dl className="divide-y divide-border rounded-card border border-border bg-surface shadow-card">
        {faqs.map((f) => (
          <div key={f.q} className="p-5">
            <dt className="font-semibold">{f.q}</dt>
            <dd className="mt-2 text-muted">{f.a}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
