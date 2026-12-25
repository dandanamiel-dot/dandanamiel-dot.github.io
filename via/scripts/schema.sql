create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null,
  password_hash text not null,
  role text not null default 'editor' check (role in ('admin','editor','viewer')),
  created_at timestamptz not null default now()
);
create table if not exists sessions (
  token_hash text primary key,
  user_id uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null
);
create table if not exists login_failures (key text not null, at timestamptz not null default now());
create index if not exists login_failures_key on login_failures (key, at);

create table if not exists settings (key text primary key, value jsonb not null);

create table if not exists contacts (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique,
  name text not null default '',
  business text not null default '',
  city text not null default '',
  tags text[] not null default '{}',
  notes text not null default '',
  -- pending: אין עדיין אישור לקבלת דיוור, subscribed: אישר, opted_out: ביקש הסרה
  status text not null default 'pending' check (status in ('pending','subscribed','opted_out')),
  consent_source text not null default '',
  consent_at timestamptz,
  opted_out_at timestamptz,
  source text not null default '',
  last_inbound_at timestamptz,
  unread int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists contacts_status on contacts (status);

create table if not exists groups (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text not null default '',
  created_at timestamptz not null default now()
);
create table if not exists group_members (
  group_id uuid not null references groups(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  primary key (group_id, contact_id)
);
create index if not exists group_members_contact on group_members (contact_id);

create table if not exists media (
  id uuid primary key default gen_random_uuid(),
  mime text not null,
  bytes bytea not null,
  created_at timestamptz not null default now()
);

create table if not exists templates (
  id uuid primary key default gen_random_uuid(),
  content_sid text unique,
  name text not null,
  category text not null check (category in ('MARKETING','UTILITY')),
  body text not null,
  footer text not null default '',
  image_id uuid references media(id),
  buttons jsonb not null default '[]',
  variables jsonb not null default '[]',
  status text not null default 'draft' check (status in ('draft','pending','approved','rejected','paused','disabled')),
  rejection_reason text not null default '',
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived boolean not null default false
);

create table if not exists campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  template_id uuid not null references templates(id),
  values jsonb not null default '{}',
  image_id uuid references media(id),
  all_contacts boolean not null default false,
  include_groups uuid[] not null default '{}',
  exclude_groups uuid[] not null default '{}',
  status text not null default 'scheduled' check (status in ('scheduled','sending','done','canceled','failed')),
  status_note text not null default '',
  run_key text not null default '',
  scheduled_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  progress_at timestamptz not null default now(),
  unit_cost numeric(10,5) not null default 0,
  is_demo boolean not null default false,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists campaigns_created on campaigns (created_at desc);

create table if not exists recipients (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references campaigns(id) on delete cascade,
  contact_id uuid references contacts(id) on delete set null,
  phone text not null,
  name text not null default '',
  status text not null default 'pending'
    check (status in ('pending','sending','queued','sent','delivered','read','failed','skipped','unknown')),
  sid text,
  error_code text,
  error_message text,
  sent_at timestamptz,
  delivered_at timestamptz,
  read_at timestamptz,
  replied_at timestamptz,
  unique (campaign_id, phone)
);
create index if not exists recipients_campaign on recipients (campaign_id, status);
create index if not exists recipients_sid on recipients (sid);
create index if not exists recipients_contact on recipients (contact_id, sent_at desc);
create index if not exists recipients_sent on recipients (sent_at);

create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references contacts(id) on delete cascade,
  direction text not null check (direction in ('in','out')),
  body text not null default '',
  media_url text,
  media_type text,
  sid text unique,
  status text not null default '',
  error_code text,
  created_at timestamptz not null default now()
);
create index if not exists messages_contact on messages (contact_id, created_at);

create table if not exists report_links (
  id uuid primary key default gen_random_uuid(),
  token text not null unique,
  campaign_id uuid references campaigns(id) on delete cascade,
  days int,
  expires_at timestamptz not null,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists audit (
  id bigint generated always as identity primary key,
  user_name text not null,
  action text not null,
  detail text not null default '',
  at timestamptz not null default now()
);
