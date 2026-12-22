-- Golden Tide Retreat: the owner's real room names, prices and contact details replace the
-- sample data from db/seed.sql.
--
-- Only rows that still hold the sample values are touched, so anything already edited in
-- /admin is kept, and a fresh database (no rooms yet) is unchanged. Room ids stay the same,
-- so bookings keep their room, and their price snapshots are not affected.
--
-- Beds, views and capacity are not confirmed by the owner yet. The sample claims are removed,
-- and every room sleeps 2 until the owner gives the real number (edit it in /admin/rooms).
update rooms r set
  name = v.name, slug = v.slug, base_price = v.price, max_occupancy = 2,
  description = 'Air-conditioned room at our beachfront homestay, with breakfast included.',
  amenities = '{"AC"}'
from (values
  ('sea-breeze-suite',   'Sea Breeze Suite',   6500, 'Room 1', 'room-1', 3500),
  ('sunset-room',        'Sunset Room',        5200, 'Room 2', 'room-2', 3500),
  ('coral-room',         'Coral Room',         4200, 'Room 3', 'room-3', 4500),
  ('driftwood-room',     'Driftwood Room',     3900, 'Room 4', 'room-4', 4500),
  ('lagoon-family-room', 'Lagoon Family Room', 7800, 'Room 5', 'room-5', 3500),
  ('palm-nook',          'Palm Nook',          3200, 'Room 6', 'room-6', 3500)
) as v(old_slug, old_name, old_price, name, slug, price)
where r.partner_id = '00000000-0000-4000-8000-000000000001'
  and r.slug = v.old_slug and r.name = v.old_name and r.base_price = v.old_price;

-- Settings rows are optional, so make sure there is one to fill in. Only where the rooms above
-- exist: a fresh database gets its row from db/seed.sql.
insert into settings (partner_id, key, value)
select partner_id, 'property', '{"name":"Golden Tide Retreat","timezone":"Asia/Kolkata"}'::jsonb
from rooms where partner_id = '00000000-0000-4000-8000-000000000001' and slug = 'room-1'
on conflict (partner_id, key) do nothing;

-- Contact details: fill only the blanks. A row saved before the settings fix may hold a JSON
-- string instead of an object, so unwrap it first.
with current as (
  select partner_id, key,
         case when jsonb_typeof(value) = 'string' then (value #>> '{}')::jsonb else value end as v
  from settings
  where partner_id = '00000000-0000-4000-8000-000000000001' and key = 'property'
)
update settings s set value = c.v || jsonb_build_object(
  'phone',   coalesce(nullif(c.v ->> 'phone', ''),   '+91 70288 46840'),
  'email',   coalesce(nullif(c.v ->> 'email', ''),   'goldentideretreat@gmail.com'),
  'address', coalesce(nullif(c.v ->> 'address', ''), 'Tarkarli Bhutnath Wairy Beach Road, Wayari, Maharashtra 416606, India'))
from current c
where s.partner_id = c.partner_id and s.key = c.key;

-- Number behind the WhatsApp button on the landing page card (and the /go/ links).
update listings set
  phone_whatsapp = coalesce(phone_whatsapp, '+917028846840'),
  phone_call     = coalesce(phone_call, '+917028846840')
where partner_id = '00000000-0000-4000-8000-000000000001';
