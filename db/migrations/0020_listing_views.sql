-- Listing views and daily totals (plan 13 S2).
--
-- A view is a `usage_events` row with meter `listing_view` and channel `page`.
-- The privacy rules of migration 0008 hold: no address, browser or visitor id.

alter table usage_events drop constraint usage_events_meter_check;
alter table usage_events add constraint usage_events_meter_check check (meter in ('enquiry_click', 'listing_view'));
alter table usage_events drop constraint usage_events_channel_check;
alter table usage_events add constraint usage_events_channel_check
  check (channel in ('whatsapp', 'call', 'maps', 'page') and (channel = 'page') = (meter = 'listing_view'));

-- One total per Partner, Indian calendar day and kind of event. Kept after the
-- raw events are deleted.
create table usage_daily (
  partner_id uuid not null references partners(id) on delete cascade,
  day        date not null,
  meter      text not null,
  channel    text not null,
  src        text not null,
  n          integer not null check (n > 0),
  primary key (partner_id, day, meter, channel, src)
);

alter table usage_daily enable row level security;
create policy partner_isolation on usage_daily to app_partner
  using (partner_id = nullif(current_setting('app.partner_id', true), '')::uuid)
  with check (partner_id = nullif(current_setting('app.partner_id', true), '')::uuid);
