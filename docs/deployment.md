# Deployment

Today: **Vercel** (Next.js app) + **Supabase** (Postgres and photos), both in Mumbai since 2026-12-23. **The site is moving from Vercel to Google Cloud Run, also in Mumbai** (ADR 035): see [Google Cloud in Mumbai](#google-cloud-in-mumbai). Both run since 2026-12-24 and every merge to `main` deploys to both, but the domain still points at Vercel. Sections 1 to 4 describe the Vercel setup and go away once the move is done.

> Regions: `vercel.json` sets where the functions run (`bom1`, Mumbai), and the Supabase project sets where the data lives. Keep them together.

## 1. Supabase (database)
1. Create a project at supabase.com — region **Mumbai (ap-south-1)** for Indian guests. Save the DB password.
2. **Connect → Connection string → Transaction pooler** (port `6543`). This is `DATABASE_URL` for Vercel.
   For running migrations from your laptop either URI works; the session pooler / direct URI is fine too.
3. Apply schema + seed from your machine:
   ```bash
   DATABASE_URL="postgresql://postgres.<ref>:<password>@aws-0-ap-south-1.pooler.supabase.com:6543/postgres" npm run db:migrate
   DATABASE_URL="…same…" npm run db:seed
   ```
4. Supabase is used for Postgres and photo storage only: no supabase-js, auth or edge functions. Row-level security keeps its public API keys out ([data-model.md](data-model.md#security)).

## 2. Vercel (app)
```bash
npx vercel link            # create/link project
npx vercel env add DATABASE_URL production        # transaction pooler URI
npx vercel env add DATABASE_POOL_MAX production   # 5 (min 3, never 1)
npx vercel env add NEXT_PUBLIC_SITE_URL production
npx vercel env add CRON_SECRET production         # long random string
# optional: RAZORPAY_*, WHATSAPP_*, TELEGRAM_BOT_TOKEN, SMS_*
npx vercel --prod
```
Or connect the GitHub repo in the Vercel dashboard for automatic deploys on push (preview deployments for branches).

- **Cron**: `vercel.json` schedules `/api/cron/daily` once a day (Hobby plan allows daily crons). Vercel sends `Authorization: Bearer $CRON_SECRET`.
- **Region**: `vercel.json` sets it. Keep it next to the database.
- After the first deploy, set `NEXT_PUBLIC_SITE_URL` to the real URL and redeploy.

## Migrations on deploy
`npm run vercel-build` (`scripts/vercel-build.mjs`) runs `db:migrate` before `next build` on **production** deploys only (`VERCEL_ENV=production`), so schema changes ship with the code. Preview deploys never touch the production database. Set `DB_SEED_ON_BUILD=true` to also run the idempotent seed. On other hosts, run `npm run db:migrate` in your release step.

## Troubleshooting
- **`CONNECT_TIMEOUT` from your laptop**: some Wi-Fi/office networks block outbound ports 5432/6543. Use a phone hotspot or another network to run migrations locally, or just deploy and let the Vercel build apply them.
- **Supabase "Direct connection" (`db.<ref>.supabase.co:5432`) fails with `ENOTFOUND`**: it is IPv6-only on the free plan. Use the **Transaction pooler** URI.
- **Pages hang until a 300s function timeout while APIs work**: `DATABASE_POOL_MAX` is 1. Use 5 (code enforces a minimum of 3).
- **Deploy from a restricted sandbox fails with `fetch failed`**: run `npx vercel --prod` from a normal terminal.

## 3. Custom domain
Production lives at **discovertarkarli.com** for now. `golden-tide-retreat.vercel.app` keeps working. goldentideretreat.com is also attached to the Vercel project; per [vision.md](vision.md) it becomes the partner site's own domain later.

1. The domain and `www` are added to the Vercel project (Settings → Domains, or `npx vercel domains add <domain> golden-tide-retreat`). In the dashboard, set `www` to redirect to the bare domain.
2. At the registrar's DNS settings, remove any parking A/AAAA/CNAME records on `@` and `www`, then add the records Vercel asks for. Check them with `npx vercel domains verify <domain>`. At the time of writing:

   | Type | Host | Value |
   |---|---|---|
   | A | `@` | `216.198.79.1` |
   | A | `@` | `64.29.17.1` |
   | CNAME | `www` | `c76f06929fb3c732.vercel-dns-017.com` |

   Alternatively, point the nameservers to `ns1.vercel-dns.com` / `ns2.vercel-dns.com` and manage all DNS (including email) in Vercel.

   **above.com specifics** (discovertarkarli.com is registered there): open the domain → **Set DNS**. The options are Account default, Custom, Monetize on Above.com (parking), URL Forwarding and DNS Hosting. **Custom** nameservers stay greyed out ("Not Available - Pending Verification") until the above.com account is verified. Until then:
   - Pick **DNS Hosting**. The nameservers stay `ns1.abovedomains.com` / `ns2.abovedomains.com`.
   - In the domain's DNS records, delete existing `@` and `www` records and add the three records in the table above.
   - Make sure **Monetize on Above.com** (parking) is off for the domain.
   - Once the account is verified, you can switch to **Custom** with Vercel's nameservers instead.
3. Once the domain shows as valid in Vercel (HTTPS is automatic):
   - Set `NEXT_PUBLIC_SITE_URL=https://discovertarkarli.com` for Production and redeploy.
   - Add the domain's origin and callback URL to the Google OAuth client ([auth.md](auth.md)).
   - Point the Razorpay webhook at the new domain (below).
   - `brand.url` in `src/content/brand.ts` is the origin for canonical URLs and link previews; it must match the live domain.

## 4. After deploy
- Razorpay webhook → `https://discovertarkarli.com/api/webhooks/razorpay` (see [payments.md](payments.md)).
- Fill `settings.property` (phone, address, GSTIN) and notification recipients.
- Smoke test: make a booking, check `notifications` table.

## Google Cloud in Mumbai
One Google Cloud project, one region (`asia-south1`), nothing always on. All of it is code in `infra/`, applied with [OpenTofu](https://opentofu.org).

```
visitor → Cloudflare forwarder (infra/edge) → Cloud Run "site" → Supabase Postgres and photos
                                              Cloud Run jobs: "migrate" (each deploy), "daily" (08:00 IST)
GitHub main → tests → image → "migrate" → "site"
```

| Piece | Where | Notes |
|---|---|---|
| Site, jobs, schedule, secrets, access, budget alerts | `infra/gcp` | Secrets are created empty. Values are typed in once and never reach git or the state file |
| Domain | `infra/edge` | Google has no free custom domains in Mumbai. The forwarder only passes requests on; the domain's DNS must be on Cloudflare |
| Image | `Dockerfile` | Also runs `scripts/migrate.mjs` and `scripts/run-daily.mjs` |
| Deploys | `deploy` job in `.github/workflows/ci.yml` | Runs on a push to `main` after every test passes. Google trusts this repository's `main` branch by its numeric id, so no key is stored. It is skipped until the repository variable `GCP_PROJECT_ID` exists |

**First set-up:** create the project, link billing, turn on the services the set-up itself needs (`gcloud services enable cloudresourcemanager.googleapis.com serviceusage.googleapis.com iam.googleapis.com storage.googleapis.com`) and create a versioned bucket `<project id>-tofu-state`. Put `project_id`, `billing_account`, `admin_emails`, `google_client_id` and `supabase_url` in `infra/gcp/prod.auto.tfvars` (git-ignored). Then `tofu init -backend-config="bucket=<project id>-tofu-state"` and `tofu apply`; give each secret a value; set `run_site = true` and apply again. Copy the `github_variables` output into the repository's variables, plus `MEDIA_BASE_URL` (the new public photo folder), and re-run the CI run of the latest `main` commit: the re-run reads the new variables, so no new push is needed.

**Daily job:** the second apply creates the `daily` schedule switched on. While another host still runs the daily job, pause it at once (`gcloud scheduler jobs pause daily --location=asia-south1`), or guests get messages twice. It is paused until stage 4 of the move. OpenTofu does not manage the pause: a plan shows no changes while the job is paused.

**Limits on use and spending:**
| Limit | Set in | Stops spending? |
|---|---|---|
| At most 2 copies of the site, 40 requests each, 60 seconds a request, nothing running when idle | `infra/gcp` | Yes, by capping how fast it can grow |
| [Spend cap](https://docs.cloud.google.com/billing/docs/how-to/budgets-spend-caps) on Cloud Run | Billing → Budgets, by hand | Yes: it **pauses the site** until next month or until lifted. It is not instant, and what was used before it acts is billed |
| Alerts at 50, 90 and 100 percent of `monthly_budget`, and when the forecast passes 100. The amount is in the **billing account's own currency** | `infra/gcp` | No, email only |
| Old images deleted, three kept | `infra/gcp` | Keeps storage in the free allowance |

The forwarder's free plan allows [100,000 requests a day](https://developers.cloudflare.com/workers/platform/pricing/), and every image or script the site itself serves counts. Past that, visitors see an error until midnight UTC.

**Roll back:** `gcloud run services update-traffic site --region asia-south1 --to-revisions <revision>=100`.

**Moving the data** (`scripts/move-region.mjs`): copies photos, then every table in one transaction, compares each table with the original, and points photo links at the new project. It only reads the old project, and refuses to overwrite bookings unless given `--replace`. `scripts/move-steps.mjs` holds the checks around it, and the owner runs both from a runbook.

## Choosing plans for a commercial site
Read from the providers' own pages on 2026-12-22. **Chosen: Google Cloud Run in Mumbai** (ADR 035).

| Host | Commercial use on the free plan | What to know |
|---|---|---|
| Vercel Hobby | **No**: [terms, section 4](https://vercel.com/legal/terms) limit it to personal or non-commercial use | [Pro](https://vercel.com/docs/plans/pro-plan) allows it: $20 a month, no code change |
| Google Cloud Run | No ban found on the pages read | [2 million requests a month free](https://cloud.google.com/run/pricing), but needs a billing account, a container build and a scheduler for the daily job. Free [domain mapping](https://docs.cloud.google.com/run/docs/mapping-custom-domains) works in Tokyo and Singapore, not Mumbai, and Google calls it a preview that is not production-ready; the supported route is a load balancer at about $18 a month |
| Netlify Free | [Yes](https://www.netlify.com/blog/introducing-netlify-free-plan) | Functions run in Ohio unless you pay, far from guests and the database. [300 credits a month](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/), 15 per production deploy; when they run out the site goes offline |
| Render Free | [Not for production](https://render.com/docs/free) | Sleeps after 15 idle minutes and takes about a minute to wake |
| Cloudflare Workers Free | No ban found | [10 ms of processor time per request](https://developers.cloudflare.com/workers/platform/limits/), which server-rendered pages can exceed. Photo processing would need another home. Used only as the forwarder |
| Northflank Sandbox | [Terms](https://northflank.com/legal/terms) rule out commercial use they have not approved | Nearest [region](https://northflank.com/docs/v1/application/run/deploy-to-a-region) is Delhi |

**Supabase Free**: no ban on commercial use found in the parts of its [terms](https://supabase.com/terms) that were read. It [pauses](https://supabase.com/docs/guides/platform/free-project-pausing) a project after 7 days of low activity, has [no backups](https://supabase.com/docs/guides/platform/backups), and includes [500 MB of database, 1 GB of files and 5 GB of traffic](https://supabase.com/pricing.md). An uploaded photo is stored at five sizes, so files and photo traffic are the first limits to watch.

## Migrating to another host
| Component | Replace with | Change |
|---|---|---|
| Supabase Postgres | Neon, RDS, Cloud SQL, any VPS Postgres 13+ | `pg_dump`/`pg_restore`, then change `DATABASE_URL` |
| Vercel | Any Node 18+ host (Render, Railway, Fly, Docker, VPS) | `npm run build && npm start`; schedule `GET /api/cron/daily` with the Bearer secret (crontab, GitHub Actions…) |
| Supabase Storage (photos) | S3 / R2 / local | implement `StorageProvider` in `src/lib/storage/index.ts`, copy the files, and update the URLs in `rooms.photos` and `listings.photos` |

No code uses Vercel-specific APIs.
