-- Partner applications: a business asks to join from /partners/apply; a platform admin approves it (ADR 030).
-- partner_id stays null until approval, which creates the Partner, its listing and the owner's membership.
create table partner_applications (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references users(id) on delete cascade,
  partner_id   uuid references partners(id) on delete set null,
  status       text not null default 'draft'
               check (status in ('draft', 'submitted', 'changes_requested', 'approved', 'declined')),
  -- The form as typed (strings), so a half-filled draft can be saved. Checked in full on submit and again on approval.
  details      jsonb not null default '{}',
  review_note  text,
  submitted_at timestamptz,
  reviewed_at  timestamptz,
  reviewed_by  text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create trigger partner_applications_updated_at before update on partner_applications
  for each row execute function set_updated_at();
-- One open application per person.
create unique index partner_applications_open_idx on partner_applications (user_id)
  where status in ('draft', 'submitted', 'changes_requested');
create index partner_applications_status_idx on partner_applications (status, submitted_at);
create index partner_applications_partner_idx on partner_applications (partner_id);

-- Like memberships: Partner code may read its own row and never write one.
alter table partner_applications enable row level security;
create policy partner_isolation on partner_applications to app_partner
  using (partner_id = nullif(current_setting('app.partner_id', true), '')::uuid)
  with check (partner_id = nullif(current_setting('app.partner_id', true), '')::uuid);
revoke insert, update, delete on partner_applications from app_partner;
