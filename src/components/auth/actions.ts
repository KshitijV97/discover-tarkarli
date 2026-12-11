"use server";

import { AuthError, CredentialsSignin } from "next-auth";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { signIn } from "@/auth";
import { safeCallbackUrl } from "@/lib/auth/roles";
import { confirmInvite, deletePasskey, StaffAuthError } from "@/lib/server/platform-staff-auth";
import { getSessionUser } from "@/lib/server/session";

export type FormResult = { error?: string } | undefined;

/** Auth.js signs in by throwing a redirect; a wrong code arrives as CredentialsSignin. */
async function credentialsSignIn(provider: "totp" | "passkey", fields: Record<string, string>, callbackUrl: string, wrong: string): Promise<FormResult> {
  try {
    await signIn(provider, { ...fields, redirectTo: safeCallbackUrl(callbackUrl, "/console") });
  } catch (err) {
    if (err instanceof CredentialsSignin && err.code === "locked") return { error: "Too many wrong codes. Code sign-in is paused for 15 minutes; a passkey still works." };
    if (err instanceof AuthError) return { error: wrong };
    throw err; // the success redirect
  }
}

export async function signInWithTotp(_prev: FormResult, form: FormData): Promise<FormResult> {
  const email = String(form.get("email") ?? "").trim();
  const code = String(form.get("code") ?? "").replace(/\s/g, "");
  if (!email || !/^\d{6}$/.test(code)) return { error: "Enter your email and the 6-digit code from your authenticator app." };
  return credentialsSignIn("totp", { email, code }, String(form.get("callbackUrl") ?? ""), "That email and code didn't match. Use the newest code in your app.");
}

export async function signInWithPasskey(challengeId: string, response: string, callbackUrl: string): Promise<FormResult> {
  return credentialsSignIn("passkey", { challengeId, response }, callbackUrl, "That passkey isn't registered here, or the request expired. Try again or use your authenticator code.");
}

/** Finish a setup link with the first code from the app, then go and sign in with the next code. */
export async function confirmSetupAction(_prev: FormResult, form: FormData): Promise<FormResult> {
  const token = String(form.get("token") ?? "");
  const code = String(form.get("code") ?? "");
  try {
    await confirmInvite(token, code);
  } catch (err) {
    if (err instanceof StaffAuthError) return { error: err.message };
    throw err;
  }
  redirect("/signin?setup=done");
}

export async function removePasskeyAction(form: FormData): Promise<void> {
  const user = await getSessionUser();
  if (!user) redirect("/signin?callbackUrl=/account");
  await deletePasskey(user.id, String(form.get("id") ?? ""));
  revalidatePath("/account");
}
