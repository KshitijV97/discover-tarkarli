---
name: partner-listing
description: Turn a Partner's public listing on or off on discovertarkarli.com, or list Partners and their state. Use when the owner says hide, suspend, pause, delist, list or relist a partner or stay.
---

# Partner listing on/off

The switch is `partners.status`: `active` = listed, `suspended` = hidden everywhere (landing page, stay page, Golden Tide's own page). Nothing is deleted. Bookings already made stay valid. Every change writes `admin_audit_log` (`partner.status`).

## Local database
```bash
npm run partner:status -- list
npm run partner:status -- off <slug>
npm run partner:status -- on <slug>
```

## Production
Changing production is a state-changing step. Do not run it yourself and never print or upload env values (see CLAUDE.local.md). Use the `runbook` skill to hand the owner a short Runbook whose one step runs the command above with `DATABASE_URL` set from the production env file, marked `outputMark: secret` or `skip` so nothing is shown. Always run `list` first and confirm the slug with the owner.

The owner can also use `/admin/partners` (admin sign-in) or run this SQL against production:
```sql
update partners set status = 'suspended' where slug = '<slug>';  -- or 'active'
```
(Direct SQL skips the audit row; prefer the page or the script.)

Future: the same action becomes the `set_partner_status` tool of the Platform MCP server (docs/plans/12-platform-mcp-server.md).
