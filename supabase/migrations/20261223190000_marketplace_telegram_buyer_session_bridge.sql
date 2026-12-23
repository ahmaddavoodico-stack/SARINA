-- Telegram Mini App buyer profile bridge.
-- Branch-only migration: review and apply only to an authorized development database.
alter table public.marketplace_buyer_profiles
  add column if not exists sarina_user_id uuid references public.users(id) on delete set null;
create unique index if not exists marketplace_buyer_profiles_sarina_user_id_key
  on public.marketplace_buyer_profiles (sarina_user_id) where sarina_user_id is not null;

create table if not exists public.marketplace_channel_sessions (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in ('telegram', 'bale', 'eitaa')),
  channel_identity_id uuid not null references public.marketplace_channel_identities(id) on delete cascade,
  sarina_user_id uuid not null references public.users(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  init_data_hash text not null unique check (init_data_hash ~ '^[a-f0-9]{64}$'),
  platform_auth_at timestamptz not null,
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint marketplace_channel_sessions_expiry_check check (expires_at > issued_at and expires_at <= issued_at + interval '30 minutes')
);
create index if not exists marketplace_channel_sessions_user_active_idx on public.marketplace_channel_sessions (sarina_user_id, channel, expires_at desc) where revoked_at is null;
create index if not exists marketplace_channel_sessions_expiry_idx on public.marketplace_channel_sessions (expires_at) where revoked_at is null;
alter table public.marketplace_channel_sessions enable row level security;
revoke all on table public.marketplace_channel_sessions from public, anon, authenticated;
grant select, insert, update, delete on table public.marketplace_channel_sessions to service_role;
comment on table public.marketplace_channel_sessions is 'Hashed, short-lived sessions issued only after server-side verification of a messaging platform identity.';
comment on column public.marketplace_buyer_profiles.sarina_user_id is 'Canonical SARINA identity linked only after server-side channel-session verification.';
