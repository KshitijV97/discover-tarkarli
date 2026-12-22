import type { Metadata } from "next";
import { formatDate, todayInTz } from "@/lib/dates";
import { acLabel, whatsappLink, type AcKind } from "@/lib/listings";
import { normalizePhone } from "@/lib/booking/rules";
import { PARTNER_TYPES } from "@/lib/partner-application";
import { listPendingApplications, type PendingApplication } from "@/lib/server/platform-applications-repo";
import { requirePlatformAdmin } from "@/lib/server/session";
import { ReviewList, type ReviewItem } from "./ReviewList";

export const metadata: Metadata = { title: "Applications", robots: { index: false } };
export const dynamic = "force-dynamic";

function toItem(a: PendingApplication): ReviewItem {
  const f = a.form;
  const stay = f.partnerType === "stay";
  const facts: [string, string | null | undefined][] = [
    ["Contact", f.contactName], ["Account email", a.applicantEmail], ["WhatsApp", f.phoneWhatsapp], ["Calls", f.phoneCall],
    ["Area", f.area], ["Address", f.address], ["Maps link", f.mapsUrl], ["One line", f.tagline], ["Description", f.summary],
    ["More details", f.body], ["Highlights", f.highlights], ["Rooms", stay ? f.roomCount : null],
    ["Air conditioning", stay ? acLabel((f.ac as AcKind) ?? null) : null], ["Price from", f.priceFrom ? `₹${f.priceFrom}` : null],
  ];
  return {
    id: a.id, submittedAt: a.submittedAt.toISOString(), title: f.businessName ?? "Unnamed",
    sub: `${PARTNER_TYPES.find((t) => t.value === f.partnerType)?.label ?? f.partnerType} · sent ${formatDate(todayInTz("Asia/Kolkata", a.submittedAt))}`,
    facts: facts.filter((x): x is [string, string] => !!x[1]),
    whatsapp: whatsappLink(normalizePhone(f.phoneWhatsapp ?? ""), `Hi, this is Discover Tarkarli about your application for ${f.businessName}.`),
  };
}

export default async function ApplicationsPage() {
  await requirePlatformAdmin("/admin/applications");
  const items = (await listPendingApplications()).map(toItem);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold">Applications</h1>
        <p className="mt-2 text-muted">Businesses asking to join. Approving publishes their page straight away and gives them the Partner console. You can hide them later under Partners.</p>
      </div>
      <ReviewList items={items} />
    </div>
  );
}
