-- SARINA unified identity: canonical account links and one-time link challenges.
-- Additive only. This migration is branch-only until reviewed and applied.
-- No phone-based account matching or automatic identity linking is performed.

alter table public.marketplace_channel_identities
  add column if not exists sarina_user_id uuid
  references public.users(id) on delete set null;

create unique index if not exists marketplace_channel_identities_one_per_channel_user_uidx
  on public.marketplace_channel_identities(channel, sarina_user_id)
  where sarina_user_id is not null;

create index if not exists marketplace_channel_identities_sarina_user_idx
  on public.marketplace_channel_identities(sarina_user_id, channel)
  where sarina_user_id is not null;

create table if not exists public.marketplace_identity_link_challenges (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in ('telegram','bale')),
  external_user_id text not null,
  target_sarina_user_id uuid not null references public.users(id) on delete cascade,
  challenge_hash text not null unique
    check (challenge_hash ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  failed_attempts integer not null default 0
    check (failed_attempts between 0 and 5),
  created_at timestamptz not null default now(),
  constraint marketplace_identity_link_challenge_expiry_check
    check (expires_at > created_at)
);

create index if not exists marketplace_identity_link_challenges_target_idx
  on public.marketplace_identity_link_challenges(target_sarina_user_id, created_at desc);

create index if not exists marketplace_identity_link_challenges_expiry_idx
  on public.marketplace_identity_link_challenges(expires_at)
  where consumed_at is null;

alter table public.marketplace_identity_link_challenges enable row level security;

revoke all on public.marketplace_identity_link_challenges from anon, authenticated;
grant all on public.marketplace_identity_link_challenges to service_role;

-- Explicitly do not backfill sarina_user_id from phone numbers, display names,
-- Telegram usernames, Bale chat IDs, or legacy buyer-profile records.
-- Provider proof and authenticated SARINA-account proof must both be verified
-- by a server-side exchange endpoint before a link is written.
