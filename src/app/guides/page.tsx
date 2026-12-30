import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/seo/JsonLd";
import { guidePath, guides } from "@/content/guides";
import { pageMetadata } from "@/lib/seo";
import { breadcrumbLd } from "@/lib/structured-data";

export const metadata: Metadata = pageMetadata({
  title: "Tarkarli travel guides",
  description: "Plan a trip to Tarkarli and Malvan: how to get there, when to go, what to do, and how to visit Sindhudurg Fort.",
  path: "/guides",
});

export default function GuidesPage() {
  return (
    <div lang="en-IN" className="container-page max-w-3xl pb-16 pt-28">
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Travel guides", path: "/guides" }])} />
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Plan your trip</p>
      <h1 className="mt-3 text-balance text-4xl font-semibold md:text-5xl">Tarkarli travel guides</h1>
      <p className="mt-4 text-lg text-muted">Short answers to what people ask before a trip to Tarkarli and Malvan.</p>
      <ul className="mt-10 grid gap-4 sm:grid-cols-2">
        {guides.map((g) => (
          <li key={g.slug}>
            <Link href={guidePath(g)} className="block h-full rounded-card border border-border bg-surface p-6 shadow-card transition hover:bg-surface-muted">
              <h2 className="text-xl font-semibold">{g.title}</h2>
              <p className="mt-2 text-sm text-muted">{g.description}</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
