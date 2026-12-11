"use client";

import { useFormState, useFormStatus } from "react-dom";
import { signInWithTotp } from "./actions";

export function TotpSignInForm({ callbackUrl }: { callbackUrl: string }) {
  const [state, action] = useFormState(signInWithTotp, undefined);
  return (
    <form action={action} className="space-y-3" aria-label="Sign in with authenticator code">
      <input type="hidden" name="callbackUrl" value={callbackUrl} />
      <label className="block text-sm font-medium">
        Email
        <input name="email" type="email" required autoComplete="username webauthn"
          className="mt-1 block min-h-12 w-full rounded-md border border-border bg-surface px-4 text-base" />
      </label>
      <label className="block text-sm font-medium">
        6-digit code from your authenticator app
        <input name="code" required inputMode="numeric" autoComplete="one-time-code" pattern="\d{3}\s?\d{3}" maxLength={7}
          className="mt-1 block min-h-12 w-full rounded-md border border-border bg-surface px-4 text-base tracking-[0.3em]" />
      </label>
      {state?.error && <p role="alert" className="rounded-md bg-danger/10 p-3 text-sm text-danger">{state.error}</p>}
      <Submit />
    </form>
  );
}

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending}
      className="flex min-h-12 w-full items-center justify-center rounded-pill bg-primary px-5 font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-60">
      {pending ? "Checking…" : "Sign in with code"}
    </button>
  );
}
