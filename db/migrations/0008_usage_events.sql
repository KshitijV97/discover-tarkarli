-- Usage events: the first meter is `enquiry_click` (a tap on a listing's WhatsApp
-- or Call button). docs/plans/13-enquiry-tracking.md S1, plan 03 S4.
--
-- Privacy by construction: there is no column for an IP, user agent, phone
-- number or message. `dedupe_key` is an HMAC with a salt that changes daily,
-- so it cannot be reversed or followed across days. Public marketing data
-- only; no guest data.

create table usage_events (
  id          bigint generated always as identity primary key,
  partner_id  uuid not null references partners(id) on delete cascade,
  listing_id  uuid references listings(id) on delete set null,
  meter       text not null check (meter in ('enquiry_click')),
  channel     text not null check (channel in ('whatsapp', 'call', 'maps')),
  src         text not null default 'other' check (src in ('card', 'detail', 'other')),
  occurred_at timestamptz not null default now(),
  dedupe_key  text not null unique
);
create index usage_events_partner_time_idx on usage_events (partner_id, occurred_at desc);
