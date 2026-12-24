# Release process

How a change reaches the live site (ADR 020). One requirement is one branch and one pull request. There are no version tags or releases.

```
request → branch from main → commits → checks → push (preview) → pull request
        → owner merges → main deploys → check the live site
```

## 1. Branch and commit
- Branch from an up-to-date `main`: `<type>/<short-slug>`, with type `feat`, `fix`, `docs` or `chore`. Roadmap slices use `feat/plan-NN-sM-<slug>`.
- Commit messages are plain English, with no AI attribution lines.

## 2. Check
```bash
npm run typecheck && npm run lint && npm test
```
The pre-push hook runs the same. Add `npm run test:integration` for anything touching the database, `npm run e2e:sanity` for a changed journey, and `npm run build` for app code or config. See [testing.md](testing.md).

## 3. Pull request
- `gh pr create --base main`, with the [template](../.github/pull_request_template.md) filled in. Use a draft while work continues.
- Vercel builds a preview for each pushed branch. It never touches the production database.
- `main` is protected: the branch must be up to date, and **"Unit tests and build"** and **"E2E sanity"** must pass. Integration, E2E regression and the container check run on every pull request too.
- The owner merges, by squash. Agents never merge.

## 4. Deploy
| Host | What happens on merge |
|---|---|
| Vercel (the way back until stage 5) | `scripts/vercel-build.mjs` applies pending migrations, then builds and goes live |
| Google Cloud Run (serves discovertarkarli.com, ADR 035) | The CI job **"Deploy to Mumbai"** runs after every test passes: it stores the image, applies migrations, then switches the site over. It is skipped until the repository variable `GCP_PROJECT_ID` exists |

Between stages 3 and 5 of the [hosting move](owner-checklist.md#hosting-move-to-mumbai) both run on each merge and share one database, so a migration must work with the version still running on the other host.

## 5. Check the live site
```bash
npm run smoke -- https://discovertarkarli.com
```
Then open the changed page. If a Vercel deployment is **Blocked** because of the commit author, fix the team membership or the author email; do not work around it.

## 6. Roll back
- **Code, on Vercel:** promote the previous production deployment in the dashboard, or revert with a new pull request.
- **Code, on Cloud Run:** send traffic back to the earlier revision ([command](deployment.md#google-cloud-in-mumbai)), then revert with a pull request.
- **Database:** migrations only go forward. Undo with a new migration, reviewed the same way.
