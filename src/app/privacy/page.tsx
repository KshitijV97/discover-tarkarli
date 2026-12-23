import type { Metadata } from "next";
import { brand } from "@/content/brand";
import { privacy as p } from "@/content/privacy";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: p.title,
  description: `What ${brand.name} knows about you, why, and who sees it.`,
  path: p.path,
});
export const dynamic = "force-dynamic";

export default function PrivacyPage() {
  return (
    <div className="container-page max-w-3xl pb-16 pt-28">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">{brand.name}</p>
      <h1 className="mt-3 text-balance text-4xl font-semibold md:text-5xl">{p.title}</h1>
      <p className="mt-3 text-sm text-muted">Last updated {p.updated}</p>
      <p className="mt-4 text-lg text-muted">{p.intro}</p>

      {p.sections.map((s) => (
        <section key={s.title} className="mt-10">
          <h2 className="text-2xl font-semibold">{s.title}</h2>
          <p className="mt-2">{s.body}</p>
          {s.points.length > 0 && (
            <ul className="mt-3 list-disc space-y-2 pl-5 text-muted">
              {s.points.map((t) => <li key={t}>{t}</li>)}
            </ul>
          )}
        </section>
      ))}

      <section className="mt-10">
        <h2 className="text-2xl font-semibold">Contact us</h2>
        <p className="mt-2">{p.contact}</p>
        <a href={`mailto:${brand.contactEmail}`} className="mt-1 inline-flex min-h-11 items-center font-semibold text-primary underline">{brand.contactEmail}</a>
        <p className="mt-5 text-sm text-muted">{p.changes}</p>
      </section>
    </div>
  );
}
