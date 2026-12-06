-- Fix for 0011 on Postgres 16+: the connecting role must be able to `set role app_partner`.
--
-- 0011 skipped its grant when `pg_has_role(current_user, 'app_partner', 'member')` was true. On PG16+
-- the role that creates `app_partner` is automatically a member with ADMIN OPTION only (no SET, no
-- INHERIT), so that test passed, the grant was skipped, and `set local role app_partner` failed with
-- "permission denied to set role" on a non-superuser host such as Supabase. Superusers (local Docker,
-- CI) were never affected, which is why nothing caught it before production.
--
-- Idempotent: does nothing when the role already has the SET option (superusers, or a manual grant).
do $$
begin
  if current_setting('server_version_num')::int >= 160000 then
    if not pg_has_role(current_user, 'app_partner', 'set') then
      begin
        execute format('grant app_partner to %I with set true', current_user);
      exception when insufficient_privilege then
        raise exception 'role % cannot set role app_partner and could not grant itself that. Run as an admin: grant app_partner to % with set true;', current_user, current_user;
      end;
    end if;
  end if;
end $$;
