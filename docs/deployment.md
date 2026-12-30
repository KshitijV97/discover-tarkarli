# Deployment

Today: **Google Cloud Run** (Next.js app) + **Supabase** (Postgres and photos), both in Mumbai, with discovertarkarli.com reaching the app through Cloudflare since 2026-12-24 (ADR 035): see [Google Cloud in Mumbai](#google-cloud-in-mumbai). The earlier **Vercel** copy still runs as the way back until stage 5 of the [move](owner-checklist.md#hosting-move-to-mumbai): every merge to `main` deploys to both, and both use the same database. Section 2 describes Vercel and goes away with it.

> Regions: `vercel.json` sets where the functions run (`bom1`, Mumbai), and the Supabase project sets where the data lives. Keep them together.

## 1. Supabase (database)
1. Create a project at supabase.com — region **Mumbai (ap-south-1)** for Indian guests. Save the DB password.
2. **Connect → Connection string → Transaction pooler** (port `6543`). This is `DATABASE_URL` on every host.
   For running migrations from your laptop either URI works; the session pooler / direct URI is fine too.
3. Apply schema + seed from your machine:
   ```bash
   DATABASE_URL="postgresql://postgres.<ref>:<password>@aws-0-ap-south-1.pooler.supabase.com:6543/postgres" npm run db:migrate
   DATABASE_URL="…same…" npm run db:seed
   ```
4. Supabase is used for Postgres and photo storage only: no supabase-js, auth or edge functions. Row-level security keeps its public API keys out ([data-model.md](data-model.md#security)).

## 2. Vercel (the way back until stage 5)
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

- **Daily job**: runs on Google Cloud, not here. To go back to Vercel, pause it there and add this to `vercel.json`: `"crons": [{ "path": "/api/cron/daily", "schedule": "30 2 * * *" }]`. Vercel sends `Authorization: Bearer $CRON_SECRET`.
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
Production lives at **discovertarkarli.com**. It is registered at above.com, its DNS is on Cloudflare's free plan, and the forwarder in `infra/edge` passes visitors to Cloud Run. `golden-tide-retreat.vercel.app` keeps working until stage 5. goldentideretreat.com is also attached to the Vercel project; per [vision.md](vision.md) it becomes the partner site's own domain later.

To connect a domain the same way:
1. Add it to Cloudflare (Free plan). Cloudflare copies the existing DNS records and marks them **Proxied**: set each to **DNS only**, so nothing changes for visitors yet. Note them down; they are the way back.
2. At the registrar, set the two nameservers Cloudflare names. On above.com: open the domain → **Set DNS** → **Custom**, available once the above.com account is verified.
3. Wait until Cloudflare shows the domain as **Active** and its Universal certificate (SSL/TLS → Edge Certificates) as active for the domain and `*.` the domain.
4. Create a Cloudflare API token with one permission, **Workers Scripts: Edit**, limited to the business account, with an end date. Keep it in a git-ignored file and delete the token when done.
5. Put `account_id`, `zone_id` and `origin` (the `site_run_url` output of `infra/gcp`) in `infra/edge/prod.auto.tfvars` (git-ignored). Run `tofu init -backend-config="bucket=<project id>-tofu-state"` in `infra/edge`, then apply only the script with `-target=cloudflare_workers_script.site`.
6. Delete the domain's old A, AAAA and CNAME records on `@` and `www` in Cloudflare, then run a full `tofu apply` straight away. Cloudflare refuses to connect a name that still has a record (error 100117). The names did not resolve for about 10 seconds. Do `www` first as a trial.
7. Turn on **SSL/TLS → Edge Certificates → Always Use HTTPS**. The forwarder does not send `http://` visitors to `https://` itself. This is a dashboard setting, not in `infra/edge`.
8. Check: `npm run smoke -- https://<domain>`, `http://` and `www` redirect to the main address, and photos load. A computer may keep the old address for up to two days.

`site_url` in `infra/gcp` and `brand.url` in `src/content/brand.ts` (canonical URLs and link previews) must match the live domain, and its origin and callback URL must be on the Google sign-in client ([auth.md](auth.md)).

**Back to Vercel:** remove the two custom domains from the `discover-tarkarli` Worker in Cloudflare, add these records as **DNS only**, and move the daily job back (section 2). Check the values under Vercel → Settings → Domains first.

| Type | Host | Value |
|---|---|---|
| A | `@` | `216.198.79.1` |
| A | `@` | `64.29.17.1` |
| CNAME | `www` | `c76f06929fb3c732.vercel-dns-017.com` |

## 4. After deploy
- Razorpay webhook → `https://discovertarkarli.com/api/webhooks/razorpay` (see [payments.md](payments.md)).
- Fill `settings.property` (phone, address, GSTIN) and notification recipients.
- Smoke test: `npm run smoke -- https://discovertarkarli.com`, then make a booking and check the `notifications` table.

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
| Domain | `infra/edge` | Google has no free custom domains in Mumbai. The forwarder only passes requests on; the domain's DNS must be on Cloudflare ([steps](#3-custom-domain)) |
| Image | `Dockerfile` | Also runs `scripts/migrate.mjs` and `scripts/run-daily.mjs` |
| Deploys | `deploy` job in `.github/workflows/ci.yml` | Runs on a push to `main` after every test passes. Google trusts this repository's `main` branch by its numeric id, so no key is stored. It is skipped until the repository variable `GCP_PROJECT_ID` exists |

**First set-up:** create the project, link billing, turn on the services the set-up itself needs (`gcloud services enable cloudresourcemanager.googleapis.com serviceusage.googleapis.com iam.googleapis.com storage.googleapis.com`) and create a versioned bucket `<project id>-tofu-state`. Put `project_id`, `billing_account`, `admin_emails`, `google_client_id` and `supabase_url` in `infra/gcp/prod.auto.tfvars` (git-ignored). Then `tofu init -backend-config="bucket=<project id>-tofu-state"` and `tofu apply`; give each secret a value; set `run_site = true` and apply again. Copy the `github_variables` output into the repository's variables, plus `MEDIA_BASE_URL` (the new public photo folder), and re-run the CI run of the latest `main` commit: the re-run reads the new variables, so no new push is needed.

**Daily job:** the second apply creates the `daily` schedule switched on. Only one host should run the daily job; Google Cloud has done so since 2026-12-24. To stop it, `gcloud scheduler jobs pause daily --location=asia-south1`; to start it again, use `resume`. OpenTofu does not manage the pause: a plan shows no changes while the job is paused.

**Adding a key later** (Razorpay, Telegram and so on): the live site reads its keys from Secret Manager, not from Vercel. In `infra/gcp/prod.auto.tfvars`, set `secrets` to the full list in `variables.tf` plus the new name. Create the empty secret first (`tofu apply -target=google_secret_manager_secret.site`), give it a value (`gcloud secrets versions add <NAME> --data-file=-`), then run a full `tofu apply`, which restarts the site with it. The site does not start with a secret that has no value.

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

## Closing the old hosting (stage 5)
The live site no longer needs Vercel or the old Supabase projects. Closing them ends the quick way back, so do it in this order. The owner does steps 1 to 5 on the dashboards.

1. **Check the live site.** `npm run smoke -- https://discovertarkarli.com` passes, a room photo opens, and its address belongs to the **new** Supabase project. The `daily` job ran this week ([runbook](runbook.md#routine-checks)).
2. **Move goldentideretreat.com first, if it is in use.** It is attached to the Vercel project and stops working when that is deleted.
3. **Note the new photo folder** (the repository variable `MEDIA_BASE_URL`). `DEFAULT_MEDIA_BASE` in `src/lib/images.ts` is used wherever that variable is not set: local development, tests and previews. If it names an old project, an agent changes it before step 5, or photos break there.
4. **Vercel:** open the project → Settings → delete the project. Pull requests no longer get a preview.
5. **Old Supabase projects** (one database, one photos): check each project's reference against the live `DATABASE_URL` and `SUPABASE_URL`, so the live one is not touched. **Pause** the old ones, use the live site for a few days, then **delete** them.
6. **Google sign-in:** remove the `golden-tide-retreat.vercel.app` addresses from the OAuth client.
7. **Code, by an agent:** remove `vercel.json`, `.vercelignore`, `scripts/vercel-build.mjs`, section 2 of this page and "Back to Vercel", and update the docs that mention previews.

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
| Cloud Run | Any Node 22+ host (Render, Railway, Fly, Docker, VPS) | `npm run build && npm start`; schedule `GET /api/cron/daily` with the Bearer secret (crontab, GitHub Actions…) |
| Supabase Storage (photos) | S3 / R2 / local | implement `StorageProvider` in `src/lib/storage/index.ts`, copy the files, and update the URLs in `rooms.photos` and `listings.photos` |

No code uses Vercel-specific APIs.
