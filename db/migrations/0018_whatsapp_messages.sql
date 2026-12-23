-- WhatsApp chats and the messages guests send (plan 16 S1, ADR 037).
--
-- Holds personal data: names, phone numbers and what guests write. Chats are
-- deleted 90 days after the guest's last message (src/lib/whatsapp/retention.ts).

create table whatsapp_conversations (
  id              uuid primary key default gen_random_uuid(),
  partner_id      uuid not null references partners(id),
  phone_number_id text not null,  -- Meta's id of OUR number
  user_id         text not null,  -- Meta's id of the guest: a guest with a username may have no phone number
  guest_phone     text,
  guest_name      text,
  last_message_at timestamptz not null,
  created_at      timestamptz not null default now(),
  unique (partner_id, phone_number_id, user_id),
  unique (id, partner_id)         -- lets a message prove it belongs to the same Partner
);
create index whatsapp_conversations_recent_idx on whatsapp_conversations (partner_id, last_message_at desc);

create table whatsapp_messages (
  id                  bigint generated always as identity primary key,
  partner_id          uuid not null references partners(id),
  conversation_id     uuid not null,
  provider_message_id text not null,
  kind                text not null,  -- Meta's type, open-ended: text, image, audio, location…
  body                text,           -- null when the message has no words
  sent_at             timestamptz not null,
  created_at          timestamptz not null default now(),
  unique (partner_id, provider_message_id),  -- Meta may deliver a message more than once
  foreign key (conversation_id, partner_id) references whatsapp_conversations (id, partner_id) on delete cascade
);
create index whatsapp_messages_chat_idx on whatsapp_messages (conversation_id, sent_at);

do $$
declare t text;
begin
  foreach t in array array['whatsapp_conversations', 'whatsapp_messages'] loop
    execute format('alter table %I enable row level security', t);
    execute format(
      'create policy partner_isolation on %I to app_partner
         using (partner_id = nullif(current_setting(''app.partner_id'', true), '''')::uuid)
         with check (partner_id = nullif(current_setting(''app.partner_id'', true), '''')::uuid)', t);
  end loop;
end $$;
