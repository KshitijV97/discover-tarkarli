// Shared constants for the E2E server (serve.mjs) and the Playwright tests.
// Throwaway values only: nothing here is a real secret or a real person.

export const E2E_PORT = 3100;
export const E2E_BASE_URL = `http://localhost:${E2E_PORT}`;

/** Signs the session cookies the tests mint (e2e/auth.ts). Test-only value. */
export const E2E_AUTH_SECRET = "e2e-only-not-a-secret-0123456789abcdef";
/** The in-memory photo storage (fake-storage.mjs). */
export const E2E_STORAGE_PORT = 3102;
export const E2E_STORAGE_KEY = "e2e-storage-not-a-secret";
export const E2E_CRON_SECRET = "e2e-cron-only-not-a-secret";

/**
 * Env for the app under test. Every payment and messaging credential is blank,
 * so bookings confirm instantly and notifications are logged as `skipped`.
 * serve.mjs refuses to start if your .env files hold a credential-looking key
 * that is not listed here, so add any new provider key to this list.
 */
export const E2E_ENV = {
  AUTH_SECRET: E2E_AUTH_SECRET,
  AUTH_URL: E2E_BASE_URL,
  CRON_SECRET: E2E_CRON_SECRET,
  NEXT_PUBLIC_SITE_URL: E2E_BASE_URL,
  NEXT_PUBLIC_MEDIA_BASE_URL: "",
  // Never the real storage: a fake on this machine.
  SUPABASE_URL: `http://127.0.0.1:${E2E_STORAGE_PORT}`,
  SUPABASE_SERVICE_ROLE_KEY: E2E_STORAGE_KEY,
  AUTH_GOOGLE_ID: "",
  AUTH_GOOGLE_SECRET: "",
  ADMIN_EMAILS: "",
  STAFF_EMAILS: "",
  PAYMENT_PROVIDER: "",
  RAZORPAY_KEY_ID: "",
  RAZORPAY_KEY_SECRET: "",
  RAZORPAY_WEBHOOK_SECRET: "",
  WHATSAPP_ACCESS_TOKEN: "",
  WHATSAPP_PHONE_NUMBER_ID: "",
  WHATSAPP_API_VERSION: "",
  WHATSAPP_APP_SECRET: "",
  WHATSAPP_WEBHOOK_VERIFY_TOKEN: "",
  TELEGRAM_BOT_TOKEN: "",
  SMS_PROVIDER: "",
  MSG91_AUTH_KEY: "",
  TWILIO_ACCOUNT_SID: "",
  TWILIO_AUTH_TOKEN: "",
  TWILIO_FROM: "",
  EMAIL_PROVIDER: "",
  EMAIL_FROM: "",
  RESEND_API_KEY: "",
  VERCEL_OIDC_TOKEN: "",
};

/** Users created in the E2E database. Tests sign in as them with a minted session cookie. */
export const E2E_USERS = {
  admin: { id: "00000000-0000-4000-8000-0000000000a1", email: "admin@e2e.test", name: "E2E Admin", role: "admin" },
  staff: { id: "00000000-0000-4000-8000-0000000000a2", email: "staff@e2e.test", name: "E2E Staff", role: "staff" },
  guest: { id: "00000000-0000-4000-8000-0000000000a3", email: "guest@e2e.test", name: "E2E Guest", role: "guest" },
};

export const E2E_DB_NAME = "golden_tide_e2e";
export const E2E_PG_PORT = 54331;

/** Server URL (postgres db) and the E2E database URL. CI sets E2E_DATABASE_URL to its Postgres service. */
export function e2eDatabaseUrls() {
  const server = process.env.E2E_DATABASE_URL ?? `postgres://postgres:postgres@127.0.0.1:${E2E_PG_PORT}/postgres`;
  const db = new URL(server);
  db.pathname = `/${E2E_DB_NAME}`;
  return { server, db: db.toString() };
}
