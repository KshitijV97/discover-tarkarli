import "server-only";
import {
  generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse,
  type AuthenticationResponseJSON, type AuthenticatorTransport, type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON, type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import {
  consumeChallenge, createChallenge, getPasskey, listPasskeys, markPasskeyUsed, savePasskey, type StaffUser,
} from "./platform-staff-auth";

/**
 * Passkeys (WebAuthn) via SimpleWebAuthn. The relying party is the site the browser is on
 * (discovertarkarli.com, a Vercel preview, localhost), taken from the request when the challenge is
 * made and stored with it; the answer is checked against that same origin. Passkeys are bound to that
 * domain by the browser, so one made on a preview only works on that preview.
 */
const RP_NAME = "Discover Tarkarli";

export class PasskeyError extends Error {}

/** https://host of the incoming request (Vercel and most hosts set x-forwarded-*). */
export function requestOrigin(req: Request): string {
  const h = req.headers;
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? new URL(req.url).host;
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  const proto = h.get("x-forwarded-proto")?.split(",")[0]?.trim() ?? (local ? "http" : "https");
  return `${proto}://${host}`;
}

const rpIdOf = (origin: string) => new URL(origin).hostname;

/** `other` = a phone or security key. Otherwise the browser is asked for this device's own fingerprint, face or screen lock. */
export async function registrationOptions(user: StaffUser, origin: string, other = false): Promise<{ challengeId: string; options: PublicKeyCredentialCreationOptionsJSON }> {
  const existing = await listPasskeys(user.id);
  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID: rpIdOf(origin),
    userID: new TextEncoder().encode(user.id),
    userName: user.email ?? user.id,
    userDisplayName: user.name ?? user.email ?? "",
    attestationType: "none",
    excludeCredentials: existing.map((p) => ({ id: p.id })),
    // Discoverable credentials, so signing in needs no email.
    authenticatorSelection: { residentKey: "required", userVerification: other ? "preferred" : "required" },
    // Without this the browser may lead with a QR code or security key instead of the fingerprint sensor.
    preferredAuthenticatorType: other ? undefined : "localDevice",
  });
  const c = await createChallenge("register", user.id, origin, new Date(), options.challenge);
  return { challengeId: c.id, options };
}

export async function finishRegistration(userId: string, challengeId: string, response: RegistrationResponseJSON, name: string): Promise<void> {
  const c = await consumeChallenge(challengeId, "register");
  if (!c || c.userId !== userId) throw new PasskeyError("This passkey request expired. Please try again.");
  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response, expectedChallenge: c.challenge, expectedOrigin: c.origin, expectedRPID: rpIdOf(c.origin), requireUserVerification: false,
    });
  } catch (err) {
    throw new PasskeyError(`The passkey could not be verified: ${(err as Error).message}`);
  }
  if (!verification.verified || !verification.registrationInfo) throw new PasskeyError("The passkey could not be verified.");
  const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;
  await savePasskey({
    id: credential.id, userId, publicKey: credential.publicKey, counter: credential.counter,
    transports: credential.transports ?? [], deviceType: credentialDeviceType, backedUp: credentialBackedUp,
    name: name.trim().slice(0, 60) || "Passkey",
  });
}

export async function loginOptions(origin: string): Promise<{ challengeId: string; options: PublicKeyCredentialRequestOptionsJSON }> {
  const options = await generateAuthenticationOptions({ rpID: rpIdOf(origin), userVerification: "preferred" });
  const c = await createChallenge("login", null, origin, new Date(), options.challenge);
  // Lead with this device; a passkey kept on a phone can still be chosen.
  return { challengeId: c.id, options: { ...options, hints: ["client-device"] } };
}

/** Check a passkey answer. Returns the user, or null for anything that does not verify (never throws on bad input). */
export async function finishLogin(challengeId: string, responseJson: string): Promise<StaffUser | null> {
  let response: AuthenticationResponseJSON;
  try {
    response = JSON.parse(responseJson);
  } catch {
    return null;
  }
  if (!response || typeof response.id !== "string") return null;
  const c = await consumeChallenge(challengeId, "login");
  if (!c) return null;
  const found = await getPasskey(response.id);
  if (!found) return null;
  try {
    const { verified, authenticationInfo } = await verifyAuthenticationResponse({
      response, expectedChallenge: c.challenge, expectedOrigin: c.origin, expectedRPID: rpIdOf(c.origin), requireUserVerification: false,
      credential: { id: found.passkey.id, publicKey: found.passkey.publicKey as Uint8Array<ArrayBuffer>, counter: found.passkey.counter, transports: found.passkey.transports as AuthenticatorTransport[] },
    });
    if (!verified) return null;
    await markPasskeyUsed(found.passkey.id, found.user.id, authenticationInfo.newCounter);
    return found.user;
  } catch (err) {
    console.warn("[passkey] sign-in rejected:", (err as Error).message);
    return null;
  }
}

/**
 * Passkey endpoints take JSON from this site only. A cross-site form cannot send application/json
 * without a CORS preflight, and a browser always sends Origin on a cross-site POST.
 */
export function sameOriginJson(req: Request): boolean {
  if (!(req.headers.get("content-type") ?? "").startsWith("application/json")) return false;
  const origin = req.headers.get("origin");
  return !origin || origin === requestOrigin(req);
}
