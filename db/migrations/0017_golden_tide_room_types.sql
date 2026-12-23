-- Golden Tide Retreat: the owner asked for its rooms to be grouped by price, so guests see two choices, not
-- six numbered rooms. The names can be changed in /admin/rooms. Only rooms that still have the owner's
-- original name and price, and no type yet, are touched. A fresh database (no rooms) is unchanged.
update rooms set room_type = case base_price when 3500 then 'Standard room' else 'Premium room' end
where partner_id = '00000000-0000-4000-8000-000000000001'
  and room_type = '' and name ~ '^Room [1-6]$' and base_price in (3500, 4500);
