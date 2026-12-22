-- Sample data. Re-runnable: rooms and menu only when the Partner has none (so renamed
-- rooms never get sample ones beside them), settings only when missing.

insert into rooms (partner_id, name, slug, description, max_occupancy, base_price, amenities, sort_order)
select '00000000-0000-4000-8000-000000000001'::uuid, v.name, v.slug, v.description, v.occ, v.price, v.amenities::text[], v.sort_order from (values
  ('Sea Breeze Suite', 'sea-breeze-suite',
   'Our largest room, with a private balcony facing the Arabian Sea and a king bed.',
   4, 6500, '{"Sea view","Balcony","King bed","AC"}', 1),
  ('Sunset Room', 'sunset-room',
   'West-facing room with the best sunset light in the house. Queen bed and day lounger.',
   3, 5200, '{"Sea view","Queen bed","AC"}', 2),
  ('Coral Room', 'coral-room',
   'Bright, airy double opening onto the garden, a short walk from the sand.',
   2, 4200, '{"Garden view","Double bed","AC"}', 3),
  ('Driftwood Room', 'driftwood-room',
   'Rustic timber interiors, twin or double setup, ideal for friends travelling together.',
   2, 3900, '{"Garden view","Twin/Double","AC"}', 4),
  ('Lagoon Family Room', 'lagoon-family-room',
   'Two connected spaces with a double bed and two singles. Great for families.',
   5, 7800, '{"Partial sea view","Family","AC"}', 5),
  ('Palm Nook', 'palm-nook',
   'A cosy hideaway under the coconut palms, perfect for solo travellers or couples.',
   2, 3200, '{"Garden view","Double bed","Fan + AC"}', 6)
) as v(name, slug, description, occ, price, amenities, sort_order)
where not exists (select 1 from rooms where partner_id = '00000000-0000-4000-8000-000000000001');

insert into menu_items (partner_id, name, description, category, price, veg, sort_order)
select '00000000-0000-4000-8000-000000000001'::uuid, * from (values
  ('Prawn Gassi', 'Coastal prawn curry in coconut and tamarind', 'Mains', 480.00, false, 1),
  ('Kingfish Rava Fry', 'Semolina-crusted kingfish, pan fried', 'Mains', 520.00, false, 2),
  ('Veg Thali', 'Seasonal vegetables, dal, rice, chapati, papad', 'Mains', 320.00, true, 3),
  ('Neer Dosa with Chutney', 'Soft rice crepes, coconut chutney', 'Snacks', 180.00, true, 4),
  ('Kokum Cooler', 'Chilled kokum and mint', 'Drinks', 120.00, true, 5),
  ('Tender Coconut', 'Fresh from the grove', 'Drinks', 90.00, true, 6)
) as v(name, description, category, price, veg, sort_order)
where not exists (select 1 from menu_items where partner_id = '00000000-0000-4000-8000-000000000001');

-- Settings rows are optional (code has defaults) — seeded here so they are
-- visible/editable from day one.
insert into settings (partner_id, key, value) values
  ('00000000-0000-4000-8000-000000000001', 'deposit',      '{"type":"percent","value":30}'),
  ('00000000-0000-4000-8000-000000000001', 'meals',        '{"breakfastIncluded":true,"breakfastPrice":350,"lunchPrice":550,"dinnerPrice":650,"cutoffTime":"18:00","cutoffDaysBefore":1}'),
  ('00000000-0000-4000-8000-000000000001', 'tax',          '{"roomRateLow":5,"roomRateHigh":18,"roomThreshold":7500,"foodRate":5,"intraState":true}'),
  ('00000000-0000-4000-8000-000000000001', 'booking',      '{"minNights":1,"maxNights":30,"maxAdvanceDays":365,"holdMinutes":15,"paymentsEnabled":true,"checkInTime":"14:00","checkOutTime":"11:00"}'),
  ('00000000-0000-4000-8000-000000000001', 'property',     '{"name":"Golden Tide Retreat","timezone":"Asia/Kolkata","phone":"","email":"","address":"","gstin":""}')
on conflict do nothing;
