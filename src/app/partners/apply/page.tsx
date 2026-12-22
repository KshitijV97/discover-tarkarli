import type { Metadata } from "next";
import Link from "next/link";
import { isEditable } from "@/lib/partner-application";
import { getMyApplication } from "@/lib/server/platform-applications-repo";
import { requireUser } from "@/lib/server/session";
import { ApplyForm } from "./ApplyForm";

export const metadata: Metadata = { title: "Partner application", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function ApplyPage({ searchParams }: { searchParams: { new?: string } }) {
  const user = await requireUser("/partners/apply");
  const app = await getMyApplication(user.id);
  const again = searchParams.new === "1" && (app?.status === "approved" || app?.status === "declined");
  const name = app?.form.businessName ?? "Your business";

  if (app && !again && !isEditable(app.status)) {
    return (
      <Shell>
        {app.status === "submitted" && (
          <>
            <h1 className="text-3xl font-semibold">We have your application</h1>
            <p className="mt-3 text-muted">{name} is waiting for our check. Come back to this page to see the answer.</p>
          </>
        )}
        {app.status === "approved" && (
          <>
            <h1 className="text-3xl font-semibold">{name} is approved</h1>
            <p className="mt-3 text-muted">Your page is live. Open your console to see it and how many guests contacted you.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/console" className="inline-flex min-h-11 items-center rounded-pill bg-primary px-5 text-sm font-semibold text-primary-foreground">Open your console</Link>
              <Link href="/partners/apply?new=1" className="inline-flex min-h-11 items-center rounded-pill border border-border px-5 text-sm font-semibold">List another business</Link>
            </div>
          </>
        )}
        {app.status === "declined" && (
          <>
            <h1 className="text-3xl font-semibold">We can&apos;t list {name} right now</h1>
            {app.reviewNote && <p className="mt-3 whitespace-pre-line rounded-md bg-surface-muted p-4">{app.reviewNote}</p>}
            <Link href="/partners/apply?new=1" className="mt-6 inline-flex min-h-11 items-center rounded-pill border border-border px-5 text-sm font-semibold">Start a new application</Link>
          </>
        )}
      </Shell>
    );
  }
  return (
    <Shell>
      <h1 className="text-3xl font-semibold">Tell us about your business</h1>
      <p className="mt-2 text-muted">Signed in as {user.email}. You can save and come back.</p>
      {!again && app?.status === "changes_requested" && (
        <div role="status" className="mt-6 rounded-md bg-warning/10 p-4">
          <p className="font-semibold">Please change this, then send it again:</p>
          <p className="mt-1 whitespace-pre-line">{app.reviewNote}</p>
        </div>
      )}
      <div className="mt-8"><ApplyForm initial={again ? {} : app?.form ?? {}} contactName={user.name ?? ""} /></div>
    </Shell>
  );
}

const Shell = ({ children }: { children: React.ReactNode }) => <div className="container-page max-w-2xl pb-16 pt-28">{children}</div>;
