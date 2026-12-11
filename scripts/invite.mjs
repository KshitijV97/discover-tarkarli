// Create a staff, Partner or platform-admin account (or re-issue one) and print a one-time setup link.
// The person opens it, scans the QR code with an authenticator app and confirms a code; they can then add
// a passkey from their account page. Links work once, for 24 hours. A new link closes older unused ones.
//
//   npm run auth:invite -- --email owner@example.com --partner golden-tide-retreat --role owner --name "Owner"
//   npm run auth:invite -- --email dada@example.com  --partner dada-vengurlekars-beach-house --role owner
//   npm run auth:invite -- --email you@example.com   --platform-admin
//
// Uses DATABASE_URL from the environment or .env.local, and --base (or NEXT_PUBLIC_SITE_URL) for the link.
// To invite someone on production, point DATABASE_URL at production and pass --base https://discovertarkarli.com.
// The link is a password until it is used: send it to the person directly, never in a group or a ticket.
import postgres from "postgres";
import { loadEnv } from "./env.mjs";
import { createInvite } from "./lib/invite.mjs";

loadEnv();
const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : undefined;
};

const email = opt("email");
if (!process.env.DATABASE_URL || !email || (!opt("partner") && !flag("platform-admin"))) {
  console.error("usage: npm run auth:invite -- --email <email> (--partner <slug> --role owner|staff | --platform-admin) [--name <name>] [--base <site url>]");
  process.exit(2);
}
const base = (opt("base") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false, onnotice: () => {} });
try {
  const { token, expiresAt } = await createInvite(sql, {
    email, name: opt("name"), partnerSlug: opt("partner"), role: opt("role"), platformAdmin: flag("platform-admin"), createdBy: "cli",
  });
  console.log(`Setup link for ${email.toLowerCase()} (works once, until ${expiresAt.toISOString()}):`);
  console.log(`${base}/setup/${token}`);
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await sql.end();
}
