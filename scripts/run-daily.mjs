// Calls the daily jobs on the running site. For hosts whose scheduler can start a container but should not hold the secret.
// Needs CRON_SECRET and SITE_URL.
const { CRON_SECRET, SITE_URL } = process.env;
if (!CRON_SECRET || !SITE_URL) { console.error("CRON_SECRET and SITE_URL must be set"); process.exit(2); }
const res = await fetch(new URL("/api/cron/daily", SITE_URL), { headers: { authorization: `Bearer ${CRON_SECRET}` }, signal: AbortSignal.timeout(120_000) });
console.log(`daily jobs: HTTP ${res.status}`);
process.exit(res.ok ? 0 : 1);
