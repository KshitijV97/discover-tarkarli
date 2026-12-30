# Runbook

Keeping the live site healthy, and what to do when it is not. How the hosting is set up is in [deployment.md](deployment.md); how changes ship is in [release-process.md](release-process.md).

Commands here act on the **live site**. The owner runs them, or an agent with the owner's go-ahead. Never paste a secret into chat, a pull request or a log.

## Who responds
- [NEEDS HUMAN INPUT: Who responds when the live site is down, how do they find out, and how are they reached?]
- Nothing in this repository watches the site or alerts anyone when it is down. The only automatic alerts are Google's budget emails and GitHub's emails about failed runs.

## First five minutes
1. Run the read-only check. It is safe on the live site:
   ```bash
   npm run smoke -- https://discovertarkarli.com
   ```
2. Find where it stops:

   | What you see | Likely cause | Go to |
   |---|---|---|
   | Cloudflare error, or every page fails until midnight UTC | The forwarder's free daily requests are used up, or its set-up changed | [Site is down](#site-is-down) |
   | Google error page, on every address | Cloud Run is paused by the spend cap, or a bad deploy | [Site is down](#site-is-down) |
   | Pages and the availability check fail, but "cron is protected without the secret" passes | The database: that check is the only one that needs the app but not the database | [Database problems](#database-problems) |
   | One feature fails | The latest change | [Bad deploy](#bad-deploy) |
3. Read the site's errors: Google Cloud console → Cloud Run → `site` → Logs, or
   ```bash
   gcloud run services logs read site --region asia-south1 --limit 50
   ```
4. Check what changed last: `git log --oneline -5 origin/main`, and the latest run on GitHub Actions.

## Routine checks

| When | Check | How |
|---|---|---|
| After every deploy | The site works | The smoke check above, then open the page that changed |
| Daily, by staff | Messages went out | **Messages** in the admin: look at **Failed** |
| Weekly | The daily job ran | `gcloud run jobs executions list --job daily --region asia-south1 --limit 7` |
| Weekly | Spending | Google Cloud → Billing. Limits: [deployment.md](deployment.md#google-cloud-in-mumbai) |
| Monthly | Space and traffic | Supabase dashboard, against the [free limits](deployment.md#choosing-plans-for-a-commercial-site) |
| Monthly | Who has access | **Team** in the admin: remove people who have left |

## Search and AI visibility
The site lets search engines and AI assistants read every public page, but Cloudflare can add its own rules in front of it.

1. Open `https://discovertarkarli.com/robots.txt`. It must show only our rules and a `Sitemap:` line. If it has a block managed by Cloudflare that disallows bots such as GPTBot or ClaudeBot, turn off the managed robots.txt in Cloudflare.
2. In Cloudflare, look under Security → Settings for the AI crawler policies, and allow Search and Agent. Whether to allow Training is the owner's choice: it does not affect being found in search.
3. In Google Search Console, submit `https://discovertarkarli.com/sitemap.xml` once. Do the same in Bing Webmaster Tools, which can import the site from Search Console.
4. Once a month, read Search Console's Pages and Performance reports.

## Site is down
- **Paused by the spend cap.** The cap stops Cloud Run until next month or until it is lifted, and it is set by hand under Billing → Budgets. Find out what used the money before lifting it. [NEEDS HUMAN INPUT: Is a Google Cloud spend cap set today, and at what amount?]
- **Forwarder out of requests.** It allows 100,000 a day and starts again at midnight UTC (05:30 IST).
- **Google Cloud or Cloudflare is the problem.** Until stage 5 of the hosting move, the domain can go back to Vercel: follow **Back to Vercel** in [deployment.md](deployment.md#3-custom-domain). Both copies use the same database, so no booking is lost.

## Bad deploy
1. Send visitors back to the earlier version. List the versions, then switch:
   ```bash
   gcloud run revisions list --service site --region asia-south1 --limit 5
   ```
   ```bash
   gcloud run services update-traffic site --region asia-south1 --to-revisions <revision>=100
   ```
2. Revert the change with a pull request ([rollback](release-process.md#6-roll-back)).
3. After the fix is deployed, send visitors to the newest version again. Until then, new deploys do not reach them:
   ```bash
   gcloud run services update-traffic site --region asia-south1 --to-latest
   ```

Migrations are not undone by this. Fix the database with a new migration, never by editing an old one.

If the **deploy itself failed**, the old version is still serving. Open the failed run on GitHub Actions: migrations run before the switch, so check whether they were applied.

## Database problems
- **Paused.** Supabase's free plan pauses a project after 7 days of low activity. Open the Supabase dashboard and restore it.
- **Pages hang but the API answers.** `DATABASE_POOL_MAX` is 1. It must be at least 3; use 5 ([troubleshooting](deployment.md#troubleshooting)).
- **`set role app_partner` is refused.** The error names the fix; see [architecture.md](architecture.md#partner-context-and-row-level-security-plan-01-s2-s3).
- **Data lost or damaged.** Stop and tell the owner before changing anything. **There is no backup**: the free plan has none, and the owner parked a routine of our own on 2026-12-30 (O-12).

## Daily job failed
It runs at 08:00 IST and expires old holds, sends balance reminders and the kitchen summary, adds up views and taps, deletes old data and retries messages.

1. See what happened: Google Cloud console → Cloud Run → Jobs → `daily` → Logs. The job prints the HTTP status it got from the site.
2. `401` or `503` means `CRON_SECRET` is missing or differs between the job and the site. A `5xx` other than that is an error in the site's own log.
3. Run it again. It is safe to repeat: reminders and summaries are not sent twice.
   ```bash
   gcloud run jobs execute daily --region asia-south1 --wait
   ```
   A balance reminder belongs to one day. If the job is not run that day, call those guests instead.
4. "usage roll-up failed" in the site's log does not fail the job. The next run fills in the missed days.

## Messages are not arriving
Open **Messages** in the admin and look at the status and reason.

| Status | Meaning | Do |
|---|---|---|
| Not sent (`skipped`) | The channel is off, has no keys, or has no recipient | Set it up: [notifications.md](notifications.md#channels) |
| Failed | The provider refused it. It is retried up to 5 times, by the daily job | Read the reason, fix it, then **Resend** |
| Queued | Not tried yet, or the site stopped midway | The daily job retries it; or press **Resend** |

A messaging problem never blocks a booking.

## Payment conflict
A guest paid after their hold expired and the room was already taken. Staff get a `payment.conflict` alert if Telegram or SMS is set up, and the booking page shows what to refund.
1. Call the guest and offer other dates or a refund.
2. Refund it in the Razorpay dashboard. The site does not send refunds.
3. Write what was done in **Staff notes**.

## Someone cannot sign in
- **Lost phone or authenticator:** invite the same email again from **Team**. The new link replaces the old authenticator.
- **Stolen phone or laptop:** remove their access on **Team** first. Inviting again does not remove a passkey; they remove it on their account page.
- **No platform admin can sign in:** an address in `ADMIN_EMAILS` can use Google. Otherwise use `npm run auth:invite -- --platform-admin` against the live database ([auth.md](auth.md#partner-and-staff-sign-in-authenticator-code-and-passkeys)).
- **Everyone must set up again:** `AUTH_SECRET` changed. Authenticator set-ups are locked with it, so invite those people again.

## A secret leaked
1. Make a new value at the provider (Razorpay, Telegram, Supabase and so on), so the old one stops working.
2. Add it: `gcloud secrets versions add <NAME> --data-file=-`, typing the value rather than putting it in the command.
3. Copies of the site read secrets when they start, so running ones keep the old value for a while. The next deploy from `main` starts new ones. Until stage 5, change the value on Vercel too if it is set there.
4. Run the smoke check, then turn off the old secret version.

Changing `AUTH_SECRET` signs everyone out and breaks authenticator set-ups. Changing the database password means a new `DATABASE_URL` on every host.
