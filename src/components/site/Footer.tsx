import { getT } from "@/lib/server/i18n";
import Link from "next/link";
import type { AppSettings } from "@/lib/settings";
import { Aurora } from "@/components/fx/Aurora";
import { brand } from "@/content/brand";
import { privacy } from "@/content/privacy";
import { site } from "@/content/site";

export function Footer({ property }: { property: AppSettings["property"] }) {
  const t = getT();
  return (
    <footer className="relative mt-section overflow-hidden bg-ink text-ink-foreground">
      <Aurora className="opacity-40" />
      <div className="container-page relative grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <p className="font-heading text-2xl font-semibold">{brand.name}</p>
          <p className="mt-1 text-xs font-semibold uppercase tracking-[0.2em] text-gold">{brand.region}</p>
          <p className="mt-3 max-w-sm text-sm text-ink-foreground/70">{t("Stays and food from local hosts on the Tarkarli coast. Talk to your host directly.")}</p>
        </div>
        <div className="space-y-2 text-sm">
          <p className="font-semibold">{t("Explore")}</p>
          <Link href="/#stays" className="block text-ink-foreground/70 hover:text-ink-foreground">{t("All stays")}</Link>
          <Link href="/food" className="block text-ink-foreground/70 hover:text-ink-foreground">{t("Local food")}</Link>
          <Link href="/guides" className="block text-ink-foreground/70 hover:text-ink-foreground">{t("Travel guides")}</Link>
          <Link href="/book" className="block text-ink-foreground/70 hover:text-ink-foreground">{t("Book {name}", { name: property.name })}</Link>
          <Link href={site.policies.path} className="block text-ink-foreground/70 hover:text-ink-foreground">{t(site.policies.title)}</Link>
          <Link href={privacy.path} className="block text-ink-foreground/70 hover:text-ink-foreground">{t(privacy.title)}</Link>
          <Link href="/account" className="block text-ink-foreground/70 hover:text-ink-foreground">{t("My bookings")}</Link>
          <Link href="/partners" className="block text-ink-foreground/70 hover:text-ink-foreground">{t("List your business")}</Link>
          <Link href="/travel-agents" className="block text-ink-foreground/70 hover:text-ink-foreground">{t("For travel agents")}</Link>
        </div>
        <div className="space-y-2 text-sm">
          <p className="font-semibold">{t("Contact {name}", { name: property.name })}</p>
          {property.phone && <a href={`tel:${property.phone}`} className="block text-ink-foreground/70 hover:text-ink-foreground">{property.phone}</a>}
          {property.email && <a href={`mailto:${property.email}`} className="block text-ink-foreground/70 hover:text-ink-foreground">{property.email}</a>}
          {property.address && <p className="text-ink-foreground/70">{property.address}</p>}
          {!property.phone && !property.email && !property.address && <p className="text-ink-foreground/50">{t("Contact details coming soon")}</p>}
        </div>
      </div>
      <div className="container-page relative border-t border-white/10 py-5 text-xs text-ink-foreground/50">
        <p>© {new Date().getFullYear()} {brand.name}{property.gstin ? ` · Bookings at ${property.name}, GSTIN ${property.gstin}` : ""}</p>
        <p className="mt-1">Booking software © 2026 Kshitij Vengurlekar. All rights reserved.</p>
      </div>
    </footer>
  );
}
