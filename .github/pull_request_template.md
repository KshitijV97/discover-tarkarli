## Requirement
<!-- The request in the owner's words, and the requirement it serves (link to the roadmap item or issue). -->

## What changed
<!-- Plain summary, file or area by area. -->

## Why
<!-- The decision behind it, and any alternative rejected. Link docs/decisions.md entry if one was added. -->

## Checks run
- [ ] `npm run typecheck`
- [ ] `npm run lint`
- [ ] `npm test` (unit tests added for new logic)
- [ ] `npm run test:integration` (integration tests added for anything touching the database)
- [ ] `npm run e2e:sanity` (required check; E2E test added for each new or changed journey)
- [ ] `npm run e2e` (full regression, before a release or a risky change)
- [ ] `npm run build` (required when app code or config changed)
- [ ] Browser or manual check (describe below, or say "not run")

## Database and config impact
- [ ] No migration
- [ ] New migration `db/migrations/NNNN_*.sql`: forward-only, reviewed for lock time and data loss. Production applies it during the deploy.
- [ ] New or changed env vars (listed in docs/configuration.md)
- [ ] New or changed settings keys (defaults in `src/lib/settings.ts`)

## Risk and rollback
<!-- What could break, who is affected, and how to roll back. Schema changes are not rolled back automatically. -->

## Docs updated
- [ ] Relevant file in `docs/` updated in this PR
- [ ] `docs/roadmap.md` updated if a plan slice or feature changed state

## Open items for the owner
<!-- Decisions, copy or policy the owner must confirm before or after release. -->
