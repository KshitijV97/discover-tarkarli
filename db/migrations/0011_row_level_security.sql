-- Plan 01 S3: row-level security. Partner-scoped transactions run as the `app_partner` role
-- after `set_config('app.partner_id', ...)`, and every Partner-owned table only shows and
-- accepts rows whose partner_id matches it. With no Partner set, nothing matches (fail closed).
--
-- Deliberately NOT `force row level security`: the owner role (migrations, `platform-*`
-- repos, scripts) must keep reading across Partners. The protection is that the app's
-- Partner code never runs as the owner: `withPartner` switches to `app_partner`.

do $$
begin
  if not exists (select from pg_roles where rolname = 'app_partner') then
    begin
      create role app_partner nologin nobypassrls;
    exception when duplicate_object or unique_violation then null;  -- parallel migrations
    end;
  end if;
  if not pg_has_role(current_user, 'app_partner', 'member') then
    execute format('grant app_partner to %I', current_user);
  end if;
end $$;

do $$
declare s text := current_schema();
begin
  execute format('grant usage on schema %I to app_partner', s);
  execute format('grant select, insert, update, delete on all tables in schema %I to app_partner', s);
  execute format('grant usage, select on all sequences in schema %I to app_partner', s);
  execute format('alter default privileges in schema %I grant select, insert, update, delete on tables to app_partner', s);
  execute format('alter default privileges in schema %I grant usage, select on sequences to app_partner', s);
  -- Partner code reads the Partner directory and accounts but never writes them.
  execute format('revoke insert, update, delete on partners, listings, users, user_identities from app_partner');
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'rooms', 'bookings', 'booking_rooms', 'booking_meals', 'menu_items', 'ala_carte_orders',
    'ala_carte_order_items', 'payments', 'notifications', 'admin_audit_log', 'settings',
    'usage_events', 'listings'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format(
      'create policy partner_isolation on %I to app_partner
         using (partner_id = nullif(current_setting(''app.partner_id'', true), '''')::uuid)
         with check (partner_id = nullif(current_setting(''app.partner_id'', true), '''')::uuid)', t);
  end loop;
end $$;
