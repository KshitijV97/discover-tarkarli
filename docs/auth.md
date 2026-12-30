# Sign-in (Auth.js · Google, authenticator code and passkeys; phone OTP planned)

## Overview
- **Library:** Auth.js (NextAuth v5), configured in `src/auth.ts`. It is open source and host-agnostic, and users live in our own Postgres.
- **Sessions:** signed JWT cookies (`AUTH_SECRET`), so there is no sessions table.
- **Who signs in:**
  - **Guests (optional):** see all their bookings at `/account`, and get name and email prefilled when booking. Booking without an account still works.
  - **Partner owners, staff and platform admins:** invited accounts that sign in with an authenticator-app code or a passkey (below). A Partner owner is admin at its own Partner, staff see its bookings, a platform admin is admin everywhere and alone sees `/admin/partners`. They land on `/console`.
  - **Staff / admin by Google:** env allow-lists (`ADMIN_EMAILS`, `STAFF_EMAILS`), refreshed at each Google sign-in. `ADMIN_EMAILS` counts as platform admin. Nobody can grant themselves a role. Staff can see bookings; only admins can change settings (`requireAdmin()`).
- **Access checks:** `requireStaff()`, `requireAdmin()`, `requirePlatformAdmin()` and `requireConsole()` read memberships and the platform flag from the database on every call, so removing someone works at once. The role in the JWT only decides which header links show.
- **Booking linkage:** bookings made while signed in get `bookings.user_id`. `/account` shows bookings linked to the user **or** made with their (Google-verified) email.

## Data
- `users`: email (unique, lower-case), phone (unique, E.164, for future OTP), name, image, role (`guest | staff | admin`), verification timestamps, `last_login_at`.
- `user_identities`: `(provider, provider_account_id)` → user. A person who uses Google and later phone OTP ends up on **one** account, linked by verified email or phone.
- Migration: `db/migrations/0003_users_auth.sql`.

## Code map
| File | Role |
|---|---|
| `src/auth.ts` | Auth.js config: providers, JWT/session callbacks, `googleEnabled` |
| `src/app/api/auth/[...nextauth]/route.ts` | Auth.js HTTP handlers |
| `src/lib/server/platform-users-repo.ts` | `upsertIdentityUser()`: find-or-create and link identities |
| `src/lib/auth/roles.ts` | Pure role resolution plus safe redirect check (unit-tested) |
| `src/lib/server/session.ts` | `getSessionUser()`, `requireUser()`, `requireStaff()` for server components |
| `src/components/site/actions.ts` | `signInWithGoogle`, `signOutAction` server actions |
| `src/app/signin`, `src/app/account`, `src/app/admin` | Pages |
| `src/lib/auth/otp.ts` | **Phone OTP extension point** (interface + policy) |
| `src/lib/auth/{totp,secret-box,access,tokens}.ts` | Pure: RFC 6238 codes, AES-GCM sealing, roles from memberships and lockout, link-token hashing (unit-tested) |
| `src/lib/server/platform-staff-auth.ts` | Setup links, code sign-in with lockout, memberships, passkey storage, challenges |
| `src/lib/server/passkeys.ts` | WebAuthn options and verification (SimpleWebAuthn) |
| `src/app/api/passkey/*` | Passkey registration and sign-in options (JSON, same origin only) |
| `src/components/auth/*` | Sign-in forms, passkey buttons, setup form and their server actions |
| `src/app/setup/[token]`, `src/app/console` | Setup link page, console landing page |
| `src/app/admin/team`, `src/lib/server/platform-team-repo.ts` | Invite, list and remove people from the site |
| `src/lib/auth/invite.ts`, `src/lib/email` | Invite form rules and message (pure); account email provider |
| `scripts/invite.mjs`, `scripts/lib/invite.mjs` | `npm run auth:invite` |

Gate a page: `const user = await requireStaff();` at the top of the server component. There's no edge middleware, because the DB driver runs on Node only and this keeps it portable.

## Partner and staff sign-in (authenticator code and passkeys)
Built so the team can sign in without Google (ADR 028). There is no open sign-up: every account starts with an invite.

**Invite someone from the site:** sign in as a platform admin and open **Admin → Team** (`/admin/team`). Enter their email, choose Partner owner, staff or platform admin, and press **Create invite**. The setup link is shown once, with **Copy message** and **Share on WhatsApp** (**Send on WhatsApp** opens that person's own chat when you type their number, which is used in your browser only and never saved); it is also emailed when email is set up (below). The same page lists everyone with access, how they sign in, and a **Remove** button that takes effect on their next page load. You cannot remove your own platform access. Access that comes from `ADMIN_EMAILS` / `STAFF_EMAILS` is shown but changed in the hosting settings.

**Invited people who use Google** can skip the authenticator: signing in with Google on the invited email address gives the same access. The setup page and the message offer this when Google sign-in is on.

**Email (optional):** the owner's steps are under [Account email](owner-checklist.md#account-email). On Google Cloud set `email_from` in `infra/gcp/prod.auto.tfvars` and add `RESEND_API_KEY` to `secrets`; elsewhere set `EMAIL_PROVIDER=resend`, `EMAIL_FROM` (an address on a domain verified with the provider) and `RESEND_API_KEY`. `src/lib/email` is the interface; add a provider there. A failed email never loses the invite: the page says so and still shows the link.

**Invite someone from a terminal** (needed for the very first platform admin; on the machine whose `DATABASE_URL` points at the right database):
```bash
npm run auth:invite -- --email owner@example.com --partner golden-tide-retreat --role owner --name "Owner name"
npm run auth:invite -- --email dada@example.com --partner dada-vengurlekars-beach-house --role owner
npm run auth:invite -- --email you@example.com --platform-admin
```
Add `--base https://discovertarkarli.com` when inviting someone on production (and point `DATABASE_URL` there). The command prints a link that works once, for 24 hours. **The link is a password until it is used**: send it to that person directly. Running the command again for the same email closes the old link and, once the new one is confirmed, replaces their authenticator (use this when someone loses their phone). It never removes a passkey; they can do that on `/account`.

**What the person does:**
1. Opens the link and installs an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password…).
2. Scans the QR code (or types the key shown), enters the code, presses **Finish setup**.
3. On `/signin`, under **Partner and staff sign-in**, enters their email and the next code. They land on `/console`.
4. Optional: on `/account`, open **Fingerprint or face sign-in** and press **Use fingerprint or face on this device** (a passkey). Next time, **Sign in with fingerprint or face** needs no typing. Do it once per device. The browser is asked for the device's own sensor or screen lock; a phone or security key is the second choice. It is a closed row under the bookings, with no reminders elsewhere. Browsers built into other apps often cannot use the sensor: open the page in Safari or Chrome.

**Rules:** a code works once; five wrong codes in a row pause code sign-in for 15 minutes (a passkey still works); a passkey made on one site (for example a Vercel preview) works only on that site; TOTP secrets are encrypted with a key derived from `AUTH_SECRET`, so changing `AUTH_SECRET` means inviting everyone again. **Remove access** on `/admin/team`; it applies on the next page load.

**After signing in** (any method), a Partner or platform admin lands on `/console` and allow-listed staff on `/admin`, unless they were on their way to a particular page. Guests go back to where they were. A Partner's `/account` leads to the console and lists stays only if they booked some.

**Partners who apply themselves** need no invite: they sign in with Google, apply at `/partners/apply`, and approval gives that account the owner role (ADR 030).

## TODO: Set up Google sign-in
> **Status: live since 2026-12-23, for test users only** until the owner publishes the app on Google (step 2). The steps are kept for a set-up by hand on another host.

- [ ] 1. Go to https://console.cloud.google.com → create (or pick) a project, e.g. "Golden Tide Retreat".
- [ ] 2. **APIs & Services → OAuth consent screen**: User type **External**. App name, support email, app domain `https://discovertarkarli.com`. Scopes: `openid`, `email`, `profile` (the defaults, so Google does not require a review). Leave the logo empty: showing a name and logo needs a short [brand check](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification). On **Branding**, set the homepage `https://discovertarkarli.com` and the privacy policy `https://discovertarkarli.com/privacy`; Google refuses to publish without them. **Publish** the app ("In production"), or only test users can sign in.
- [ ] 3. **APIs & Services → Credentials → Create credentials → OAuth client ID** → Application type **Web application**.
  - Authorised JavaScript origins: `https://discovertarkarli.com`, `https://golden-tide-retreat.vercel.app` and `http://localhost:3000`
  - Authorised redirect URIs: `https://discovertarkarli.com/api/auth/callback/google`, `https://golden-tide-retreat.vercel.app/api/auth/callback/google` and `http://localhost:3000/api/auth/callback/google`
- [ ] 4. Copy the **Client ID** and **Client secret** into `.env.production.local` (and `.env.local` for development):
  ```
  AUTH_GOOGLE_ID=xxxxxxxx.apps.googleusercontent.com
  AUTH_GOOGLE_SECRET=GOCSPX-xxxxxxxx
  ```
- [ ] 5. Add them to the host.
  **Google Cloud (the live site):** put the client ID in `google_client_id` in `infra/gcp/prod.auto.tfvars`, and the secret in Secret Manager as `AUTH_GOOGLE_SECRET` (`gcloud secrets versions add AUTH_GOOGLE_SECRET --data-file=-`). Then run `tofu apply`; see [deployment.md](deployment.md#google-cloud-in-mumbai). `AUTH_SECRET` and `admin_emails` are set the same way.
  **Vercel (the way back until stage 5):**
  ```bash
  npx vercel env add AUTH_GOOGLE_ID production
  npx vercel env add AUTH_GOOGLE_SECRET production
  openssl rand -base64 32 | tr -d '\n' | npx vercel env add AUTH_SECRET production   # if not already set
  printf 'you@gmail.com' | npx vercel env add ADMIN_EMAILS production
  npx vercel --prod
  ```
- [ ] 6. Test: open `/signin` → Continue with Google → you land on `/account`. With your email in `ADMIN_EMAILS`, the header menu shows **Admin**.
- [ ] 7. If you add another domain later (for example goldentideretreat.com), add its origin and callback URL to the OAuth client (step 3).

## Phone OTP (India), planned
> **Parked (2026-12-22):** the owner wants it only if it is free, and it is not (ADR 029). The "Coming soon" button was removed from `/signin`.

Indian guests often prefer a mobile number to a Google account. The schema (`users.phone`, `user_identities` with `provider = 'phone'`) and the interface (`src/lib/auth/otp.ts`) are already in place.

**Implementation plan**
1. **Provider:** implement `OtpProvider` for **MSG91 OTP** (DLT-registered template, sender ID; the `send`/`verify` APIs handle code generation and expiry) or **Twilio Verify**. Register it by env (`OTP_PROVIDER=msg91`).
2. **Request endpoint** `POST /api/auth/otp/request { phone }`:
   - `normalizePhone()` (in `lib/booking/rules.ts`) → E.164
   - rate limits from `OTP_POLICY` (per phone and per IP) → `provider.send()`
   - always respond 200, so the endpoint never reveals whether an account exists
3. **Auth.js Credentials provider** `phone-otp` in `src/auth.ts`:
   - `authorize({ phone, code })` → `provider.verify()`
   - then `upsertIdentityUser({ provider: "phone", providerAccountId: phone, email: null, emailVerified: false })`
   - and set `users.phone` / `phone_verified_at`
   - credentials providers need the JWT strategy, which is already in use
4. **UI:** add phone input to `/signin` → 6-digit code input (auto-advance, resend after 30s).
5. **Account linking:** if a signed-in Google user verifies a phone, attach the identity to the current user instead of creating a new one.
6. **Bookings:** also show bookings where `guest_phone` equals the verified phone (extend `listBookingsForUser`).
7. **Compliance:** DLT registration of the OTP template (with MSG91). Store no OTP codes in plain text: hash them if self-managed.
