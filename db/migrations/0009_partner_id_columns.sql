-- Plan 01 S1: every Partner-owned table gets `partner_id` (docs/plans/01-tenancy-core.md).
--
-- Existing rows are backfilled to Partner #1 (Golden Tide Retreat) by the column
-- default. The default STAYS for now so the app, which does not yet pass a Partner,
-- keeps working unchanged; S2 makes services pass `partnerId` and drops the
-- defaults. Row-level security comes in S3. No guest data is written here.

do $$
declare t text;
begin
  foreach t in array array[
    'rooms', 'bookings', 'booking_rooms', 'booking_meals', 'menu_items',
    'ala_carte_orders', 'ala_carte_order_items', 'payments', 'notifications'
  ] loop
    execute format(
      'alter table %I add column partner_id uuid not null
         default ''00000000-0000-4000-8000-000000000001'' references partners(id)', t);
    execute format('create index %I on %I (partner_id)', t || '_partner_idx', t);
  end loop;
end $$;

-- Audit log: the text `tenant_id` placeholder becomes a real reference.
alter table admin_audit_log drop column tenant_id;
alter table admin_audit_log add column partner_id uuid not null
  default '00000000-0000-4000-8000-000000000001' references partners(id);
create index admin_audit_log_partner_idx on admin_audit_log (partner_id, created_at desc);

-- Settings are per Partner: the key is unique within a Partner.
alter table settings add column partner_id uuid not null
  default '00000000-0000-4000-8000-000000000001' references partners(id);
alter table settings drop constraint settings_pkey;
alter table settings add primary key (partner_id, key);

-- Two Partners may each have a room with the same slug.
alter table rooms drop constraint rooms_slug_key;
alter table rooms add constraint rooms_partner_slug_key unique (partner_id, slug);

-- booking_rooms takes its Partner from the booking (like `stay`), and the
-- no-double-booking constraint is scoped by Partner.
create or replace function booking_rooms_sync_from_booking() returns trigger
language plpgsql as $$
declare b bookings%rowtype;
begin
  select * into b from bookings where id = new.booking_id;
  new.stay := daterange(b.check_in, b.check_out, '[)');
  new.blocks_inventory := booking_status_blocks(b.status);
  new.partner_id := b.partner_id;
  return new;
end $$;

alter table booking_rooms drop constraint booking_rooms_no_overlap;
alter table booking_rooms add constraint booking_rooms_no_overlap
  exclude using gist (partner_id with =, room_id with =, stay with &&) where (blocks_inventory);
