import NextAuth, { CredentialsSignin, type NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { upsertIdentityUser, type UserRole } from "@/lib/server/platform-users-repo";
import { loadAccess, StaffAuthError, verifyTotpSignIn } from "@/lib/server/platform-staff-auth";
import { finishLogin } from "@/lib/server/passkeys";
import { resolvePartner } from "@/lib/server/partner-context";
import { hasConsole, roleAt } from "@/lib/auth/access";

/**
 * Auth.js (NextAuth v5) — portable, users stored in our own Postgres.
 * Sessions are signed JWT cookies (no session table).
 *
 * Sign-in methods (docs/auth.md):
 * - Google, for guests and allow-listed staff, when AUTH_GOOGLE_ID/SECRET are set.
 * - Authenticator-app code (TOTP) and passkeys, for invited staff, Partner owners and platform admins
 *   (ADR 028). Accounts are created only by `npm run auth:invite`; there is no open sign-up.
 *
 * Env: AUTH_SECRET (required; also seals TOTP secrets), AUTH_GOOGLE_ID + AUTH_GOOGLE_SECRET (Google),
 *      ADMIN_EMAILS / STAFF_EMAILS (role allow-lists for Google sign-in).
 */
export const googleEnabled = !!process.env.AUTH_GOOGLE_ID && !!process.env.AUTH_GOOGLE_SECRET;

class LockedSignin extends CredentialsSignin {
  code = "locked";
}

const str = (v: unknown) => (typeof v === "string" ? v : "");

const config: NextAuthConfig = {
  providers: [
    ...(googleEnabled ? [Google({ authorization: { params: { prompt: "select_account" } } })] : []),
    Credentials({
      id: "totp",
      name: "Authenticator app",
      credentials: { email: {}, code: {} },
      async authorize(c) {
        try {
          const u = await verifyTotpSignIn(str(c.email), str(c.code));
          return u ? { id: u.id, email: u.email, name: u.name } : null;
        } catch (err) {
          if (err instanceof StaffAuthError && err.code === "locked") throw new LockedSignin();
          throw err;
        }
      },
    }),
    Credentials({
      id: "passkey",
      name: "Passkey",
      credentials: { challengeId: {}, response: {} },
      async authorize(c) {
        const u = await finishLogin(str(c.challengeId), str(c.response));
        return u ? { id: u.id, email: u.email, name: u.name } : null;
      },
    }),
  ],
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 30 },
  pages: { signIn: "/signin", error: "/signin" },
  trustHost: true,
  callbacks: {
    async signIn({ account, profile }) {
      if (account?.provider === "google") {
        // Only accept Google accounts with a verified email.
        return !!profile?.email && profile.email_verified === true;
      }
      // TOTP and passkey users were checked in authorize().
      return account?.type === "credentials";
    },
    async jwt({ token, account, profile, user }) {
      // Runs with `account` only at sign-in: create/link our user and stamp the token.
      if (account && account.provider === "google" && profile) {
        const u = await upsertIdentityUser({
          provider: "google",
          providerAccountId: account.providerAccountId,
          email: profile.email ?? null,
          emailVerified: profile.email_verified === true,
          name: profile.name ?? null,
          image: (profile as { picture?: string }).picture ?? null,
        });
        token.uid = u.id;
        token.name = u.name;
        token.email = u.email;
        token.picture = u.image;
      } else if (account?.type === "credentials" && user?.id) {
        token.uid = user.id;
        token.name = user.name;
        token.email = user.email;
      }
      if (account && token.uid) {
        // The token's role only drives what the header shows; pages re-check access on every request.
        const access = await loadAccess(token.uid as string);
        token.role = access ? roleAt(access, await resolvePartner()) : "guest";
        token.console = access ? hasConsole(access) : false;
      }
      return token;
    },
    async session({ session, token }) {
      if (token.uid) {
        session.user.id = token.uid as string;
        session.user.role = (token.role as UserRole) ?? "guest";
        session.user.console = token.console === true;
      }
      return session;
    },
  },
};

export const { handlers, auth, signIn, signOut } = NextAuth(config);
