-- Plan 01 S2: services now pass the Partner (`currentPartnerId()`), so a forgotten
-- partner_id is an error instead of silently landing on Partner #1.
-- booking_rooms is filled by its trigger from the booking, so it needs none.
do $$
declare t text;
begin
  foreach t in array array[
    'rooms', 'bookings', 'booking_rooms', 'booking_meals', 'menu_items',
    'ala_carte_orders', 'ala_carte_order_items', 'payments', 'notifications',
    'admin_audit_log', 'settings'
  ] loop
    execute format('alter table %I alter column partner_id drop default', t);
  end loop;
end $$;
