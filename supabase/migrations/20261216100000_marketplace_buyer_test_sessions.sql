-- Phase-one buyer registration: intentionally non-verified test code.
-- A browser-scoped opaque session identifies the buyer profile for orders and inbox access.
alter table public.marketplace_buyer_profiles
  add column if not exists first_name text,
  add column if not exists last_name text;

create table if not exists public.marketplace_buyer_sessions (
  token_hash text primary key,
  buyer_profile_id uuid not null references public.marketplace_buyer_profiles(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index if not exists marketplace_buyer_sessions_profile_idx
  on public.marketplace_buyer_sessions(buyer_profile_id, expires_at desc);
alter table public.marketplace_buyer_sessions enable row level security;
revoke all on public.marketplace_buyer_sessions from anon, authenticated;
grant all on public.marketplace_buyer_sessions to service_role;
comment on table public.marketplace_buyer_sessions is
  'Opaque browser-scoped phase-one buyer sessions. Test code is not real phone verification; sessions are issued only by the service-role edge function.';
