-- One row per message sent on our WhatsApp number (plan 16 S2, ADR 037): the count behind the
-- monthly allowance. A row is written BEFORE Meta is called, so simultaneous sends cannot pass the limit.
--
-- No text and no phone number here, but Meta's message id can reveal the guest's number, so the
-- daily job deletes rows after 90 days like the chats. No link to a chat: deleting one must not
-- lower the count.

create table whatsapp_sends (
  id                  uuid primary key default gen_random_uuid(),  -- also our reference in Meta's updates
  partner_id          uuid not null references partners(id),       -- who the number belongs to
  phone_number_id     text not null,                               -- Meta's id of OUR number
  dedupe_key          text,                                        -- null: sent outside the app
  kind                text not null check (kind in ('reply', 'handover', 'outside')),
  for_platform        boolean not null default false,              -- a Platform chat, not one of the Partner's guests
  provider_message_id text,
  created_at          timestamptz not null default now(),
  delivered_at        timestamptz,  -- Meta counts a message in the month it was delivered
  failed_at           timestamptz   -- not sent, or not delivered: gives its place back
);
-- One live message per key; after a failure the same key may be tried again.
create unique index whatsapp_sends_dedupe_idx on whatsapp_sends (partner_id, dedupe_key) where failed_at is null;
create index whatsapp_sends_number_idx on whatsapp_sends (partner_id, phone_number_id, created_at);
create index whatsapp_sends_provider_idx on whatsapp_sends (partner_id, provider_message_id);

alter table whatsapp_sends enable row level security;
create policy partner_isolation on whatsapp_sends to app_partner
  using (partner_id = nullif(current_setting('app.partner_id', true), '')::uuid)
  with check (partner_id = nullif(current_setting('app.partner_id', true), '')::uuid);
