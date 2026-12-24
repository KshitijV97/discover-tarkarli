-- Golden Tide Retreat: how many guests each room sleeps, from the owner (2026-12-24). Every room fits a
-- couple and a child, so 3; Rooms 3 and 4 sleep 4. The site counts a child as a guest.
-- Only rooms still at the provisional 2 from migration 0014 are touched, so a number already changed in
-- /admin/rooms is kept. A fresh database (no rooms) is unchanged.
update rooms set max_occupancy = case when slug in ('room-3', 'room-4') then 4 else 3 end
where partner_id = '00000000-0000-4000-8000-000000000001'
  and slug in ('room-1', 'room-2', 'room-3', 'room-4', 'room-5', 'room-6')
  and max_occupancy = 2;
