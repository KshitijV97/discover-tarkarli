import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StayCard } from "@/components/discover/StayCard";
import { FaqList } from "@/components/seo/FaqList";
import { JsonLd } from "@/components/seo/JsonLd";
import { guideBySlug, guidePath, guides } from "@/content/guides";
import { formatDate } from "@/lib/dates";
import { pageMetadata } from "@/lib/seo";
import { listPublishedListings } from "@/lib/server/platform-listings-repo";
import { breadcrumbLd, guideLd } from "@/lib/structured-data";

export const dynamic = "force-dynamic";

type Props = { params: { slug: string } };

export function generateMetadata({ params }: Props): Metadata {
  const g = guideBySlug(params.slug);
  return g ? pageMetadata({ title: g.title, description: g.description, path: guidePath(g) }) : {};
}

const LONG = { day: "numeric", month: "long", year: "numeric" } as const;

export default async function GuidePage({ params }: Props) {
  const g = guideBySlug(params.slug);
  if (!g) notFound();
  const stays = await listPublishedListings("stay");
  return (
    <>
      <article lang="en-IN" className="container-page max-w-3xl pb-16 pt-28">
        <JsonLd data={[guideLd(g), breadcrumbLd([{ name: "Home", path: "/" }, { name: "Travel guides", path: "/guides" }, { name: g.title, path: guidePath(g) }])]} />
        <Link href="/guides" className="inline-flex min-h-11 items-center text-sm text-muted hover:underline">← Travel guides</Link>
        <h1 className="mt-2 text-balance text-4xl font-semibold md:text-5xl">{g.title}</h1>
        <p className="mt-3 text-sm text-muted">Checked on <time dateTime={g.updated}>{formatDate(g.updated, LONG)}</time></p>
        <p className="mt-6 rounded-card border border-gold/40 bg-gold/10 p-5 text-lg">{g.answer}</p>
        {g.sections.map((s) => (
          <section key={s.heading} className="mt-10">
            <h2 className="text-2xl font-semibold">{s.heading}</h2>
            {s.body?.map((p) => <p key={p} className="mt-3">{p}</p>)}
            {s.points && <ul className="mt-3 list-disc space-y-2 pl-5">{s.points.map((p) => <li key={p}>{p}</li>)}</ul>}
          </section>
        ))}
        <section className="mt-12">
          <h2 className="mb-5 text-2xl font-semibold">Common questions</h2>
          <FaqList faqs={g.faqs} />
        </section>
        <section className="mt-10 text-sm text-muted">
          <h2 className="font-semibold text-foreground">Sources</h2>
          <ul className="mt-2">
            {g.sources.map((s) => <li key={s.url}><a href={s.url} rel="noopener" className="inline-flex min-h-11 items-center underline">{s.label}</a></li>)}
          </ul>
        </section>
        <nav aria-label="More guides" className="mt-10">
          <h2 className="font-semibold">More guides</h2>
          <ul className="mt-2">
            {guides.filter((x) => x.slug !== g.slug).map((x) => <li key={x.slug}><Link href={guidePath(x)} className="inline-flex min-h-11 items-center text-primary underline">{x.title}</Link></li>)}
          </ul>
        </nav>
      </article>
      {stays.length > 0 && (
        <section className="container-page pb-16">
          <h2 className="mb-6 text-2xl font-semibold">Places to stay in Tarkarli</h2>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">{stays.map((s) => <StayCard key={s.id} listing={s} />)}</div>
        </section>
      )}
    </>
  );
}
