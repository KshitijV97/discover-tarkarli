import type { Metadata } from "next";
import { requirePlatformAdmin } from "@/lib/server/session";
import { listPartners } from "@/lib/server/platform-partners-repo";
import { Card } from "@/components/ui/Card";
import { setPartnerStatusAction } from "./actions";

export const metadata: Metadata = { title: "Partners", robots: { index: false } };
export const dynamic = "force-dynamic";

const LABEL = { active: "Listed", suspended: "Hidden", applied: "Not yet listed" } as const;

export default async function AdminPartnersPage() {
  await requirePlatformAdmin("/admin/partners");
  const partners = await listPartners();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold">Partners</h1>
        <p className="mt-2 text-muted">Switch a Partner on or off across discovertarkarli.com. Hiding removes it from the landing page and its own page. Nothing is deleted and existing bookings stay valid.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {partners.map((p) => {
          const on = p.status === "active";
          return (
            <Card key={p.id} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{p.name}</p>
                  <p className="text-xs text-muted">/{p.slug} · {p.partnerType} · listing {p.listingStatus ?? "none"}</p>
                </div>
                <span className={`rounded-pill px-2.5 py-1 text-xs font-semibold ${on ? "bg-primary-soft text-primary" : "bg-surface-muted text-muted"}`}>{LABEL[p.status]}</span>
              </div>
              <form action={setPartnerStatusAction} className="mt-4">
                <input type="hidden" name="slug" value={p.slug} />
                <input type="hidden" name="status" value={on ? "suspended" : "active"} />
                <button type="submit" className={`min-h-11 rounded-pill px-5 text-sm font-semibold ${on ? "border border-border hover:bg-surface-muted" : "bg-primary text-primary-foreground hover:bg-primary/90"}`}>
                  {on ? "Hide from the site" : "List on the site"}
                </button>
              </form>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
