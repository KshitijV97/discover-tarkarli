import { getT } from "@/lib/server/i18n";
import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/server/session";
import { listBookingsForUser } from "@/lib/server/bookings";
import { formatDate, todayInTz } from "@/lib/dates";
import { getSettings } from "@/lib/server/settings-repo";
import { formatINR } from "@/lib/money";
import { img } from "@/lib/images";
import { Avatar } from "@/components/site/Header";
import { RevealGroup, RevealItem } from "@/components/fx/Reveal";
import { hasConsole } from "@/lib/auth/access";
import { listPasskeys, loadAccess } from "@/lib/server/platform-staff-auth";
import { AddPasskey } from "@/components/auth/AddPasskey";
import { removePasskeyAction } from "@/components/auth/actions";

export const metadata: Metadata = { title: "Your account", robots: { index: false } };
export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = {
  pending: "bg-warning/15 text-warning", confirmed: "bg-success/15 text-success", checked_in: "bg-primary-soft text-primary",
  checked_out: "bg-surface-muted text-muted", cancelled: "bg-danger/10 text-danger", expired: "bg-danger/10 text-danger",
};

export default async function AccountPage({ searchParams }: { searchParams: { denied?: string } }) {
  const t = getT();
  const user = await requireUser("/account");
  const [bookings, passkeys, settings, access] = await Promise.all([
    listBookingsForUser(user.id, user.email),
    listPasskeys(user.id),
    getSettings(),
    loadAccess(user.id), // fresh, so a newly approved Partner can add a passkey without signing in again
  ]);
  const isPartner = !!access && hasConsole(access);
  const isStaff = isPartner || access?.envRole === "staff";
  const dayOf = (d: Date) => formatDate(todayInTz(settings.property.timezone, d));
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = bookings.filter((b) => b.checkOut >= today && !["cancelled", "expired"].includes(b.status));
  const past = bookings.filter((b) => !upcoming.includes(b));

  return (
    <div className="container-page pb-10 pt-24">
      <div className="flex items-center gap-4">
        <Avatar user={user} size={56} />
        <div>
          <h1 className="text-3xl font-semibold">{user.name ? t("Hi, {name}", { name: user.name.split(" ")[0] }) : t("Hello")}</h1>
          <p className="text-sm text-muted">{user.email}</p>
        </div>
      </div>
      {searchParams.denied && <p className="mt-6 rounded-md bg-warning/10 p-3 text-sm">That page is for staff only.</p>}

      {isStaff && (
        <section className="mt-8 max-w-xl rounded-card border border-border bg-surface p-5 shadow-card">
          <h2 className="text-lg font-semibold">{isPartner ? "This is a Partner account" : "This is a staff account"}</h2>
          <p className="mt-1 text-sm text-muted">{isPartner ? "Bookings, prices, photos and your listing are in the console." : "Bookings are in the admin area."}</p>
          <Link href={isPartner ? "/console" : "/admin"} className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-pill bg-primary px-6 font-semibold text-primary-foreground transition hover:bg-primary/90 sm:w-auto">
            {isPartner ? "Open the console" : "Open admin"}
          </Link>
        </section>
      )}

      {/* A Partner sees stays only if they have booked some themselves. */}
      {(!isStaff || upcoming.length > 0) && <Section title={isStaff ? t("Stays you booked") : t("Upcoming stays")} empty={t("No upcoming stays.")} bookings={upcoming} cta />}
      {past.length > 0 && <Section title={t("Past & cancelled")} bookings={past} />}

      {isPartner && (
        <details className="mt-12 max-w-xl border-t border-border">
          <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 text-sm text-muted">
            <span className="font-semibold">Fingerprint or face sign-in</span>
            <span>{passkeys.length ? `On for ${passkeys.length} ${passkeys.length === 1 ? "device" : "devices"}` : "Off"}</span>
          </summary>
          <div id="security" className="pb-4">
            <p className="text-sm text-muted">Optional. Turn it on once on each phone or laptop you use. Your other ways to sign in keep working.</p>
            {passkeys.length > 0 && (
              <ul className="mt-3 divide-y divide-border rounded-card border border-border bg-surface" aria-label="Devices with fingerprint sign-in">
                {passkeys.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-2">
                    <div>
                      <p className="text-sm font-medium">{p.name}</p>
                      <p className="text-xs text-muted">Added {dayOf(p.createdAt)}{p.lastUsedAt ? ` · last used ${dayOf(p.lastUsedAt)}` : ""}</p>
                    </div>
                    <form action={removePasskeyAction}>
                      <input type="hidden" name="id" value={p.id} />
                      <button type="submit" className="min-h-11 rounded-pill border border-border px-4 text-sm font-semibold hover:bg-surface-muted">Remove</button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-3"><AddPasskey /></div>
          </div>
        </details>
      )}
    </div>
  );
}

function Section({ title, bookings, empty, cta }: { title: string; bookings: Awaited<ReturnType<typeof listBookingsForUser>>; empty?: string; cta?: boolean }) {
  const t = getT();
  return (
    <section className="mt-10">
      <h2 className="mb-4 text-xl font-semibold">{title}</h2>
      {bookings.length === 0 ? (
        <div className="rounded-card border border-dashed border-border p-8 text-center">
          <p className="text-muted">{empty}</p>
          {cta && <Link href="/book" className="mt-4 inline-flex rounded-pill bg-accent px-5 py-2.5 text-sm font-semibold text-accent-foreground">{t("Plan a stay")}</Link>}
        </div>
      ) : (
        <RevealGroup className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {bookings.map((b) => (
            <RevealItem key={b.reference}>
              <Link href={`/booking/${b.accessToken}`} className="group block overflow-hidden rounded-card border border-border bg-surface shadow-card transition hover:-translate-y-1 hover:shadow-raised">
                <div className="relative h-36 overflow-hidden bg-gradient-to-br from-primary/60 to-gold/50">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {b.photo && <img src={img(b.photo, 700)} alt="" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" />}
                  <span className={`absolute right-3 top-3 rounded-pill px-2.5 py-1 text-xs font-semibold backdrop-blur ${STATUS[b.status]}`}>{t(b.status.replace("_", " "))}</span>
                </div>
                <div className="p-4">
                  <p className="font-heading text-lg font-semibold">{t.date(b.checkIn)} → {t.date(b.checkOut)}</p>
                  <p className="text-sm text-muted">{b.rooms} · {t.count(b.numGuests, "guest", "guests")}</p>
                  <div className="mt-3 flex items-center justify-between text-sm">
                    <span className="font-mono text-xs text-muted">{b.reference}</span>
                    <span className="font-semibold">{formatINR(b.total)}</span>
                  </div>
                </div>
              </Link>
            </RevealItem>
          ))}
        </RevealGroup>
      )}
    </section>
  );
}
