import type { Metadata } from "next";
import Link from "next/link";
import { googleEnabled } from "@/auth";
import { pageMetadata } from "@/lib/seo";
import { FaqList } from "@/components/seo/FaqList";
import { getSessionUser } from "@/lib/server/session";

export const metadata: Metadata = pageMetadata({
  title: "List your business",
  description: "List your homestay, kitchen, boat trips or shop on Discover Tarkarli. A basic listing is free, and guests contact you directly.",
  path: "/partners",
});
export const dynamic = "force-dynamic";

const STEPS = [
  { title: "Sign in with Google", body: "It takes a moment and lets you save your application and come back to it." },
  { title: "Tell us about your business", body: "Your name, area, WhatsApp number and a short description. About ten minutes." },
  { title: "We check it", body: "We read every application ourselves, and tell you if something needs changing." },
  { title: "You're live", body: "Guests see your page and message or call you directly. You see how many did in your console." },
];

const FAQS = [
  { q: "What does a listing cost?", a: "A basic listing is free. We take no commission on what your guests pay you." },
  { q: "Who can join?", a: "Homestays, hotels, kitchens, boat and water sports operators, shops and other local businesses on the Tarkarli and Malvan coast. You must run the business yourself." },
  { q: "How do guests pay me?", a: "Directly, the way you agree with them. We never hold your guests' money." },
  { q: "What do I get?", a: "Your own page with photos, rates and a map link, WhatsApp and Call buttons, and an activity page that shows how many people opened your page and tapped to contact you." },
  { q: "Can I change my page later?", a: "Yes, from your phone, whenever you like. Changes to your text, rates and photos show at once." },
];

export default async function PartnersPage() {
  const user = await getSessionUser();
  const open = googleEnabled || !!user;
  return (
    <div className="container-page max-w-3xl pb-16 pt-28">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">For local businesses</p>
      <h1 className="mt-3 text-balance text-4xl font-semibold md:text-5xl">List your business on Discover Tarkarli</h1>
      <p className="mt-4 text-lg text-muted">For homestays, hotels, kitchens, boat trips and shops on the Tarkarli and Malvan coast. A basic listing is free. Guests contact you directly and pay you directly.</p>
      {open ? (
        <Link href="/partners/apply" className="mt-8 inline-flex min-h-12 items-center rounded-pill bg-primary px-6 font-semibold text-primary-foreground transition hover:bg-primary/90">
          {user ? "Start or continue your application" : "Sign in and apply"}
        </Link>
      ) : (
        <p role="status" className="mt-8 rounded-md bg-surface-muted p-4 text-sm">Online applications open soon. Please check back.</p>
      )}
      <ol className="mt-12 grid gap-6 sm:grid-cols-2">
        {STEPS.map((s, i) => (
          <li key={s.title} className="border-l-2 border-gold pl-4">
            <h2 className="font-semibold">{i + 1}. {s.title}</h2>
            <p className="mt-1 text-sm text-muted">{s.body}</p>
          </li>
        ))}
      </ol>
      <section className="mt-14">
        <h2 className="mb-5 text-2xl font-semibold">Questions businesses ask</h2>
        <FaqList faqs={FAQS} />
      </section>
      <p className="mt-12 text-sm text-muted">Already a Partner? <Link href="/signin?callbackUrl=/console" className="font-semibold text-primary underline">Sign in</Link></p>
    </div>
  );
}
