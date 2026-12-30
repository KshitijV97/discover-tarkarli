import type { Metadata } from "next";
import { Card } from "@/components/ui/Card";
import { formatDate, todayInTz } from "@/lib/dates";
import { emailEnabled } from "@/lib/email";
import { requirePlatformAdmin } from "@/lib/server/session";
import { listPartners } from "@/lib/server/platform-partners-repo";
import { listTeam, type TeamMember } from "@/lib/server/platform-team-repo";
import { InviteForm } from "./InviteForm";
import { removeAccessAction } from "./actions";

export const metadata: Metadata = { title: "Team", robots: { index: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

const day = (d: Date) => formatDate(todayInTz("Asia/Kolkata", d));

function methods(m: TeamMember): string {
  const list = [m.methods.google && "Google", m.methods.authenticator && "authenticator app", m.methods.passkeys > 0 && (m.methods.passkeys === 1 ? "1 passkey" : `${m.methods.passkeys} passkeys`)].filter(Boolean);
  if (list.length) return `Signs in with ${list.join(", ")}`;
  return m.inviteOpenUntil ? "Invited, not set up yet" : "Not set up. Invite them again for a new link";
}

export default async function TeamPage() {
  const me = await requirePlatformAdmin("/admin/team");
  const [team, partners] = await Promise.all([listTeam(), listPartners()]);
  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-3xl font-semibold">Team</h1>
        <p className="mt-2 text-muted">Give people access to a Partner or to the whole platform. Inviting someone again gives them a new link, for example after losing a phone.</p>
      </div>
      <Card className="p-5">
        <h2 className="text-lg font-semibold">Invite someone</h2>
        <p className="mb-4 mt-1 text-sm text-muted">{emailEnabled() ? "We email the setup link to them, and you can also send it on WhatsApp." : "Email is not set up yet, so send the setup link yourself, on WhatsApp for example."}</p>
        <InviteForm partners={partners.map((p) => ({ slug: p.slug, name: p.name }))} />
      </Card>
      <section>
        <h2 className="mb-4 text-lg font-semibold">People with access</h2>
        <ul className="grid gap-4 md:grid-cols-2" aria-label="People with access">
          {team.map((m) => (
            <li key={m.id}>
              <Card className="h-full p-5">
                <p className="break-all font-semibold">{m.name ?? m.email}</p>
                {m.name && <p className="break-all text-sm text-muted">{m.email}</p>}
                <p className="mt-1 text-xs text-muted">{methods(m)}{m.lastLoginAt ? ` · last signed in ${day(m.lastLoginAt)}` : ""}</p>
                <div className="mt-4 space-y-2">
                  {m.platformAdmin && <AccessRow userId={m.id} label="Platform admin" who={m.email} removable={m.id !== me.id} />}
                  {m.envRole !== "guest" && <p className="text-sm">{m.envRole === "admin" ? "Platform admin" : "Staff"} <span className="text-muted">(set in the hosting settings, change it there)</span></p>}
                  {m.memberships.map((x) => <AccessRow key={x.slug} userId={m.id} partner={x.slug} label={`${x.role === "owner" ? "Owner" : "Staff"} at ${x.partner}`} who={m.email} removable />)}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function AccessRow({ userId, partner, label, who, removable }: { userId: string; partner?: string; label: string; who: string | null; removable: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <p className="text-sm">{label}</p>
      {removable && (
        <form action={removeAccessAction}>
          <input type="hidden" name="userId" value={userId} />
          {partner && <input type="hidden" name="partner" value={partner} />}
          <button type="submit" aria-label={`Remove ${label} from ${who}`} className="min-h-11 rounded-pill border border-border px-4 text-sm font-semibold hover:bg-surface-muted">Remove</button>
        </form>
      )}
    </div>
  );
}
