import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ACTIVITY_PERIODS, change, parsePeriod } from "@/lib/activity";
import { formatDate } from "@/lib/dates";
import { getActivity } from "@/lib/server/activity-repo";
import { getPartnerBySlug } from "@/lib/server/platform-partners-repo";
import { requirePartnerMember } from "@/lib/server/session";
import { DayBars } from "./DayBars";

export const metadata: Metadata = { title: "Activity", robots: { index: false } };
export const dynamic = "force-dynamic";

/** How many people opened a Partner's page and tapped to contact it (plan 13 S3). */
export default async function ActivityPage({ params, searchParams }: { params: { slug: string }; searchParams: { days?: string | string[] } }) {
  const partner = await getPartnerBySlug(params.slug);
  const base = `/console/${encodeURIComponent(params.slug)}/activity`;
  await requirePartnerMember(partner?.id ?? null, base);
  if (!partner) notFound();
  const period = parsePeriod(searchParams.days);
  const { days, now, before } = await getActivity(partner.id, period);
  const tiles = [
    { label: "Page views", n: now.views, was: before.views },
    { label: "WhatsApp taps", n: now.whatsapp, was: before.whatsapp },
    { label: "Call taps", n: now.call, was: before.call },
  ];
  return (
    <div className="container-page max-w-3xl pb-10 pt-24">
      <Link href="/console" className="inline-flex min-h-11 items-center text-sm text-muted hover:underline">← Console</Link>
      <h1 className="mt-2 text-3xl font-semibold">Activity</h1>
      <p className="mt-1 text-muted">{partner.name}</p>
      <nav aria-label="Period" className="mt-6 flex flex-wrap gap-2">
        {ACTIVITY_PERIODS.map((p) => (
          <Link key={p} href={`${base}?days=${p}`} aria-current={p === period ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-pill px-5 text-sm font-semibold ${p === period ? "bg-primary text-primary-foreground" : "border border-border hover:bg-surface-muted"}`}>{p} days</Link>
        ))}
      </nav>
      <dl className="mt-6 grid gap-4 sm:grid-cols-3">
        {tiles.map((t) => (
          <div key={t.label} className="flex flex-col rounded-card border border-border bg-surface p-5 shadow-card">
            <dt className="text-sm text-muted">{t.label}</dt>
            <dd className="mt-1 text-3xl font-semibold">{t.n}</dd>
            <dd className="mt-1 text-xs text-muted">{change(t.n, t.was, period)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-5 text-sm">
        {now.views > 0
          ? `Your page was opened ${now.views} ${now.views === 1 ? "time" : "times"}, and people tapped WhatsApp or Call on it ${now.pageTaps} ${now.pageTaps === 1 ? "time" : "times"}.`
          : "Nobody has opened your page in this period. Good photos and a starting price help, and so does sharing your page's link on WhatsApp."}
        {now.taps > now.pageTaps && ` Another ${now.taps - now.pageTaps} came from your card on other pages.`}
      </p>
      <div className="mt-6 space-y-4">
        <DayBars title="Page views per day" days={days.map((d) => ({ day: d.day, n: d.views }))} unit={["view", "views"]} />
        <DayBars title="WhatsApp and call taps per day" days={days.map((d) => ({ day: d.day, n: d.whatsapp + d.call }))} unit={["tap", "taps"]} />
      </div>
      <details className="mt-4 rounded-card border border-border bg-surface p-5">
        <summary className="min-h-11 cursor-pointer content-center font-semibold">Every day as a table</summary>
        <table className="mt-3 w-full text-sm tabular-nums">
          <thead><tr className="text-left text-muted"><th className="py-2 font-medium">Day</th><th className="text-right font-medium">Views</th><th className="text-right font-medium">WhatsApp</th><th className="text-right font-medium">Call</th></tr></thead>
          <tbody>
            {[...days].reverse().map((d) => (
              <tr key={d.day} className="border-t border-border"><td className="py-2">{formatDate(d.day)}</td><td className="text-right">{d.views}</td><td className="text-right">{d.whatsapp}</td><td className="text-right">{d.call}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
      <p className="mt-6 text-sm text-muted">A tap means someone opened WhatsApp or their phone to reach you. It does not show whether they sent a message or booked. The same person counts once in 10 minutes, and we store nothing that identifies them.</p>
    </div>
  );
}
