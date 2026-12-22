import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { brand } from "@/content/brand";
import { site } from "@/content/site";
import { pageMetadata } from "@/lib/seo";
import { isPartnerActive } from "@/lib/server/platform-partners-repo";
import { getSettings } from "@/lib/server/settings-repo";

const p = site.policies;

export const metadata: Metadata = pageMetadata({
  title: p.title,
  description: `Cancellation, refund and pet rules for stays at ${brand.property}.`,
  path: p.path,
});
export const dynamic = "force-dynamic";

const link = "inline-flex min-h-11 items-center font-semibold text-primary underline";

export default async function PoliciesPage() {
  if (!(await isPartnerActive("golden-tide-retreat"))) notFound();
  const { property } = await getSettings();
  return (
    <div className="container-page max-w-3xl pb-16 pt-28">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">{property.name}</p>
      <h1 className="mt-3 text-balance text-4xl font-semibold md:text-5xl">{p.title}</h1>
      <p className="mt-4 text-lg text-muted">{p.intro}</p>

      <section className="mt-12">
        <h2 className="text-2xl font-semibold">{p.cancellation.title}</h2>
        <p className="mt-2 text-muted">{p.cancellation.body}</p>
        <dl className="mt-5 divide-y divide-border rounded-card border border-border bg-surface shadow-card">
          {p.cancellation.tiers.map((t) => (
            <div key={t.when} className="grid gap-1 p-5 sm:grid-cols-2 sm:gap-4">
              <dt className="text-muted">{t.when}</dt>
              <dd className="font-semibold">{t.refund}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-5">{p.cancellation.how}</p>
        <div className="mt-1 flex flex-wrap gap-x-6">
          {property.phone && <a href={`tel:${property.phone}`} className={link}>{property.phone}</a>}
          {property.email && <a href={`mailto:${property.email}`} className={link}>{property.email}</a>}
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-2xl font-semibold">{p.pets.title}</h2>
        <p className="mt-2">{p.pets.body}</p>
        <p className="mt-2">{p.pets.charges}</p>
      </section>

      <Link href="/book" className="mt-12 inline-flex min-h-12 items-center rounded-pill bg-primary px-6 font-semibold text-primary-foreground transition hover:bg-primary/90">Check availability</Link>
    </div>
  );
}
