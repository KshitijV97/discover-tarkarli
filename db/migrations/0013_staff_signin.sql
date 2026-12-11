-- Staff and Partner sign-in without Google: authenticator-app codes (TOTP) and passkeys, Partner
-- memberships and one-time setup links (ADR 028, docs/auth.md). Google sign-in for guests is unchanged.

-- A platform admin runs discovertarkarli.com and is admin at every Partner. Failed code attempts
-- lock TOTP sign-in for a while (passkeys still work, so a lock cannot shut the owner out).
alter table users
  add column is_platform_admin boolean not null default false,
  add column failed_signins    int not null default 0,
  add column locked_until      timestamptz;

-- Who works for which Partner. owner = runs it (settings, rooms, menu); staff = day-to-day bookings.
create table partner_memberships (
  partner_id uuid not null references partners(id) on delete cascade,
  user_id    uuid not null references users(id) on delete cascade,
  role       text not null check (role in ('owner', 'staff')),
  created_at timestamptz not null default now(),
  primary key (partner_id, user_id)
);
create index partner_memberships_user_idx on partner_memberships (user_id);
alter table partner_memberships enable row level security;
create policy partner_isolation on partner_memberships to app_partner
  using (partner_id = nullif(current_setting('app.partner_id', true), '')::uuid)
  with check (partner_id = nullif(current_setting('app.partner_id', true), '')::uuid);

-- One authenticator app per user. The seed is AES-GCM sealed (key from AUTH_SECRET); last_step is
-- the newest 30-second step already used, so a code works once.
create table user_totp (
  user_id      uuid primary key references users(id) on delete cascade,
  secret_enc   text not null,
  last_step    bigint not null default 0,
  confirmed_at timestamptz not null default now()
);

-- WebAuthn credentials. id is the credential id (base64url); counter guards against cloned keys.
create table passkeys (
  id           text primary key,
  user_id      uuid not null references users(id) on delete cascade,
  public_key   bytea not null,
  counter      bigint not null default 0,
  transports   text[] not null default '{}',
  device_type  text,
  backed_up    boolean not null default false,
  name         text not null default 'Passkey',
  created_at   timestamptz not null default now(),
  last_used_at timestamptz
);
create index passkeys_user_idx on passkeys (user_id);

-- One-time setup links. Only the SHA-256 of the token is stored. pending_secret_enc keeps the QR code
-- stable across reloads until the person confirms a code.
create table auth_invites (
  id                 uuid primary key default gen_random_uuid(),
  token_hash         text not null unique,
  user_id            uuid not null references users(id) on delete cascade,
  pending_secret_enc text,
  created_by         text not null,
  expires_at         timestamptz not null,
  used_at            timestamptz,
  created_at         timestamptz not null default now()
);
create index auth_invites_user_idx on auth_invites (user_id);

-- WebAuthn challenges, each usable once and for a few minutes. origin is the site that asked for it
-- (https://discovertarkarli.com, a preview, localhost); the answer must come from the same one.
create table auth_challenges (
  id         uuid primary key default gen_random_uuid(),
  challenge  text not null,
  purpose    text not null check (purpose in ('register', 'login')),
  origin     text not null,
  user_id    uuid references users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- Partner code (app_partner) may read its own memberships but never write them, and has no business
-- with credentials at all. Platform code (the owner role) does all of this.
revoke insert, update, delete on partner_memberships from app_partner;
revoke all on user_totp, passkeys, auth_invites, auth_challenges from app_partner;
alter table user_totp       enable row level security;
alter table passkeys        enable row level security;
alter table auth_invites    enable row level security;
alter table auth_challenges enable row level security;
