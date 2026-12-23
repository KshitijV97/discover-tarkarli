import type { Metadata } from "next";
import Link from "next/link";
import { requireConsole } from "@/lib/server/session";
import { listConsolePartners } from "@/lib/server/platform-staff-auth";
import { listingPath } from "@/lib/listings";
import { countPendingApplications } from "@/lib/server/platform-applications-repo";
import { roleAt } from "@/lib/auth/access";
import { resolvePartner } from "@/lib/server/partner-context";
import { Card } from "@/components/ui/Card";

export const metadata: Metadata = { title: "Partner console", robots: { index: false } };
export const dynamic = "force-dynamic";

const LISTED = { active: "Listed", suspended: "Hidden", applied: "Not yet listed" } as Record<string, string>;
const ROLE = { owner: "Owner", staff: "Staff", platform: "Platform admin" } as const;

/**
 * Where Partner owners, staff and platform admins land after signing in (plan 02 S2 grows it into the
 * full console). Each Partner card shows its listing and recent enquiries; the one this site runs links to /admin.
 */
export default async function ConsolePage() {
  const user = await requireConsole("/console");
  const [partners, served] = await Promise.all([listConsolePartners(user.access), resolvePartner()]);
  const waiting = user.platformAdmin ? await countPendingApplications() : 0;
  return (
    <div className="container-page pb-10 pt-24">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">{user.platformAdmin ? "Platform admin" : "Partner console"}</p>
      <h1 className="mt-2 text-3xl font-semibold">Hi, {user.name?.split(" ")[0] ?? user.email}</h1>
      {waiting > 0 && (
        <p className="mt-6 rounded-md bg-primary-soft p-3 text-sm"><Link href="/admin/applications" className="font-semibold text-primary underline">{waiting} Partner {waiting === 1 ? "application" : "applications"} to review</Link></p>
      )}
      <div className="mt-8 grid gap-4 md:grid-cols-2">
        {partners.map((p) => {
          const manages = p.id === served && roleAt(user.access, p.id) !== "guest";
          return (
            <Card key={p.id} className="p-5" data-testid={`console-partner-${p.slug}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">{p.name}</h2>
                  <p className="text-xs text-muted">{ROLE[p.role]} · {LISTED[p.status] ?? p.status}</p>
                </div>
              </div>
              <p className="mt-4 text-sm"><strong className="text-2xl font-semibold">{p.taps30d}</strong> WhatsApp and call taps in the last 30 days</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {manages && <Link href="/admin" className="inline-flex min-h-11 items-center rounded-pill bg-primary px-5 text-sm font-semibold text-primary-foreground">Bookings and settings</Link>}
                {p.listingStatus && p.role !== "staff" && <Link href={`/console/${p.slug}/listing`} className="inline-flex min-h-11 items-center rounded-pill border border-border px-5 text-sm font-semibold">Edit listing</Link>}
                {p.listingStatus && p.role !== "staff" && <Link href={`/console/${p.slug}/photos`} className="inline-flex min-h-11 items-center rounded-pill border border-border px-5 text-sm font-semibold">Photos</Link>}
                {p.status === "active" && <Link href={listingPath({ partnerSlug: p.slug, partnerType: p.partnerType })} className="inline-flex min-h-11 items-center rounded-pill border border-border px-5 text-sm font-semibold">View public page</Link>}
              </div>
            </Card>
          );
        })}
      </div>
      {user.platformAdmin && (
        <p className="mt-8 text-sm"><Link href="/admin/partners" className="font-semibold text-primary underline">List or hide Partners</Link> · <Link href="/admin/team" className="font-semibold text-primary underline">Invite people</Link></p>
      )}
      <p className="mt-8 text-sm text-muted">Sign in faster next time: <Link href="/account#security" className="font-semibold text-primary underline">add a passkey</Link>.</p>
    </div>
  );
}
