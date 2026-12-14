
create table if not exists public.marketplace_channel_order_drafts (
  id uuid primary key default gen_random_uuid(),
  channel text not null,
  external_user_id text not null,
  external_chat_id text not null,
  state text not null,
  draft_data jsonb not null default '{}'::jsonb,
  expires_at timestamptz not null default (now() + interval '2 hours'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (channel, external_user_id)
);
create index if not exists marketplace_channel_order_drafts_expiry_idx
  on public.marketplace_channel_order_drafts(expires_at);
alter table public.marketplace_channel_order_drafts enable row level security;
revoke all on public.marketplace_channel_order_drafts from anon, authenticated;
grant all on public.marketplace_channel_order_drafts to service_role;
