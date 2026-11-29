-- Real room photography replaces the Unsplash placeholders from 0004.
-- Only rooms whose photos are still empty or all placeholders are touched, so
-- anything set through /admin/rooms is kept. The files live in the public
-- `site-photos` bucket (uploaded with `npm run photos:upload`); src/lib/images.ts
-- picks the right pre-sized file for each URL.
-- All rooms share the same photos for now: they are furnished alike and only one
-- has been photographed. Give each room its own set via the admin later.
update rooms set photos = array[
  'https://jyjddmxrlxknyaopdvdg.supabase.co/storage/v1/object/public/site-photos/site/room-photo.webp',
  'https://jyjddmxrlxknyaopdvdg.supabase.co/storage/v1/object/public/site-photos/site/window-of-room.webp',
  'https://jyjddmxrlxknyaopdvdg.supabase.co/storage/v1/object/public/site-photos/site/room-interior.webp'
]
where not exists (
  select 1 from unnest(photos) as p where p not like 'https://images.unsplash.com/%'
);
