-- Partners and public listings: the first, lightweight slice of the marketplace
-- (docs/plans/03-marketplace-front.md S1, docs/plans/01-tenancy-core.md S1).
--
-- `partners` follows plan 01. Partner #1 keeps the fixed, well-known id from the
-- plan. `listings` follows plan 03 S1 (a Partner's public presence), plus a few
-- stay facts. Existing tables do NOT get `partner_id` here: that, row-level
-- security and request-scoped Partner context stay in plan 01 (see ADR 022).
-- Everything seeded below is public marketing content, no guest data.

create table partners (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name         text not null,
  partner_type text not null check (partner_type in ('stay', 'food', 'shop', 'experience')),
  status       text not null default 'applied' check (status in ('applied', 'active', 'suspended')),
  created_at   timestamptz not null default now()
);

create table listings (
  id             uuid primary key default gen_random_uuid(),
  partner_id     uuid not null references partners(id) on delete cascade,
  partner_type   text not null check (partner_type in ('stay', 'food', 'shop', 'experience')),
  title          text not null,
  tagline        text not null default '',
  summary        text not null default '',
  body           text not null default '',
  area           text not null default '',
  address        text not null default '',
  lat            numeric(9, 6),
  lng            numeric(9, 6),
  maps_url       text,
  phone_whatsapp text,
  phone_call     text,
  photos         text[] not null default '{}',
  highlights     text[] not null default '{}',
  room_count     int check (room_count is null or room_count > 0),
  ac             text check (ac in ('ac', 'non_ac', 'mixed')),
  price_from     numeric(12, 2) check (price_from is null or price_from >= 0),
  book_path      text,
  status         text not null default 'draft' check (status in ('draft', 'published')),
  sort_order     int not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (partner_id, title)
);
create index listings_browse_idx on listings (partner_type, status, sort_order);

insert into partners (id, slug, name, partner_type, status) values
  ('00000000-0000-4000-8000-000000000001', 'golden-tide-retreat', 'Golden Tide Retreat', 'stay', 'active'),
  ('00000000-0000-4000-8000-000000000002', 'dada-vengurlekars-beach-house', 'Dada Vengurlekar''s Beach House', 'stay', 'active'),
  ('00000000-0000-4000-8000-000000000003', 'hotel-vedansh', 'Hotel Vedansh', 'stay', 'active');

insert into listings (partner_id, partner_type, title, tagline, summary, body, area, maps_url, lat, lng,
                      phone_whatsapp, phone_call, photos, highlights, room_count, ac, book_path, status, sort_order) values
  ('00000000-0000-4000-8000-000000000001', 'stay', 'Golden Tide Retreat',
   'Beachfront homestay with a Konkan kitchen',
   'Six air-conditioned rooms steps from the sand, breakfast included every morning, a restaurant on site and pets welcome.',
   'Book rooms, plan your meals and pay a deposit online, all on the retreat''s own page.',
   'Tarkarli', null, null, null, null, null,
   array['https://jyjddmxrlxknyaopdvdg.supabase.co/storage/v1/object/public/site-photos/site/golden-hour-3.webp'],
   array['Beachfront', 'Breakfast included', 'Restaurant on site', 'Pet friendly'],
   6, 'ac', '/book', 'published', 1),
  ('00000000-0000-4000-8000-000000000002', 'stay', 'Dada Vengurlekar''s Beach House',
   'Family fun, mom-and-pop style, right on the beach',
   'A tiled, old-style beach house run by the Vengurlekar family. Four non-AC rooms with a rustic, lived-in feel and the sea on your doorstep.',
   E'This is the Tarkarli of old: a tiled house on the beach, run by a family who treat guests like family.\n\nThe four rooms are simple and non-AC, with an old rustic character. It suits families and groups who want the beach, a relaxed pace and a warm welcome more than hotel polish.\n\nMessage the family on WhatsApp for dates and rates.',
   'Tarkarli', 'https://maps.app.goo.gl/iTQhxyP79m4K29rM8', 16.037099, 73.482891,
   '+917620342785', '+917620342785', '{}',
   array['On the beach', 'Family run', 'Rustic tiled house', 'Non-AC'],
   4, 'non_ac', null, 'published', 2),
  ('00000000-0000-4000-8000-000000000003', 'stay', 'Hotel Vedansh',
   'A hotel stay in Tarkarli',
   'Details and photos are on the way. Message the hotel on WhatsApp for rooms and rates.',
   'We are still collecting details for this hotel. Until then, WhatsApp is the quickest way to ask about rooms, rates and dates.',
   'Tarkarli', 'https://maps.app.goo.gl/mkKzunCzKV4XRxWUA', 16.028817, 73.487563,
   '+919321879106', '+919321879106', '{}', '{}',
   null, null, null, 'published', 3);
