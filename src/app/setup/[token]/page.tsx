import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import { getInvite } from "@/lib/server/platform-staff-auth";
import { otpauthUri } from "@/lib/auth/totp";
import { googleEnabled } from "@/auth";
import { signInWithGoogle } from "@/components/site/actions";
import { SetupCodeForm } from "@/components/auth/SetupCodeForm";

// The token in the URL is the secret: never index, cache or leak it in a Referer.
export const metadata: Metadata = { title: "Set up sign-in", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

const ISSUER = "Discover Tarkarli";

export default async function SetupPage({ params }: { params: { token: string } }) {
  const invite = await getInvite(params.token);
  if (!invite) {
    return (
      <div className="container-page max-w-lg pb-16 pt-28">
        <h1 className="text-3xl font-semibold">This setup link has expired</h1>
        <p className="mt-3 text-muted">Setup links work once, for 24 hours. Ask the person who sent it for a new one.</p>
        <Link href="/signin" className="mt-6 inline-flex min-h-11 items-center rounded-pill border border-border px-5 font-semibold">Go to sign in</Link>
      </div>
    );
  }
  const uri = otpauthUri({ secret: invite.secret, issuer: ISSUER, account: invite.email });
  const qr = await QRCode.toString(uri, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
  const grouped = invite.secret.replace(/(.{4})/g, "$1 ").trim();

  return (
    <div className="container-page max-w-lg pb-16 pt-28">
      <h1 className="text-3xl font-semibold">Set up sign-in</h1>
      <p className="mt-2 text-muted">For <strong className="text-foreground">{invite.email}</strong>{invite.name ? ` (${invite.name})` : ""}.</p>

      {googleEnabled && (
        <form action={signInWithGoogle} className="mt-6 rounded-card border border-border bg-surface p-5">
          <input type="hidden" name="callbackUrl" value="/console" />
          <p className="text-sm text-muted">Is this a Google account? You can skip the steps below.</p>
          <button className="mt-3 min-h-12 rounded-pill bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary/90">Continue with Google</button>
        </form>
      )}

      <ol className="mt-8 space-y-8">
        <li>
          <h2 className="font-semibold">1. Install an authenticator app</h2>
          <p className="mt-1 text-sm text-muted">Google Authenticator, Microsoft Authenticator, 1Password or any app that shows 6-digit codes.</p>
        </li>
        <li>
          <h2 className="font-semibold">2. Scan this code with the app</h2>
          <div className="mt-3 w-56 rounded-card border border-border bg-white p-3" role="img" aria-label="QR code for your authenticator app"
            dangerouslySetInnerHTML={{ __html: qr }} />
          <p className="mt-3 text-sm text-muted">Can&apos;t scan? Add an account by hand with this key:</p>
          <p data-testid="totp-secret" className="mt-1 select-all break-all font-mono text-sm tracking-wider">{grouped}</p>
        </li>
        <li>
          <h2 className="font-semibold">3. Confirm</h2>
          <div className="mt-3"><SetupCodeForm token={params.token} /></div>
        </li>
      </ol>
      <p className="mt-10 text-xs text-muted">After this you can add a passkey from your account page, so you can sign in with your fingerprint or face.</p>
    </div>
  );
}
