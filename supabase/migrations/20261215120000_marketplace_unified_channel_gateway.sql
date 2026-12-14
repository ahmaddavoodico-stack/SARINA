create table if not exists public.marketplace_channel_identities (
  id uuid primary key default gen_random_uuid(),
  channel text not null,
  external_user_id text not null,
  external_chat_id text not null,
  display_name text,
  identity_status text not null default 'active'
    check (identity_status in ('active','blocked','revoked')),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (channel, external_user_id)
);

create table if not exists public.marketplace_channel_conversations (
  id uuid primary key default gen_random_uuid(),
  channel_identity_id uuid not null references public.marketplace_channel_identities(id) on delete cascade,
  channel text not null,
  external_chat_id text not null,
  source_order_id uuid not null references public.marketplace_orders(id) on delete cascade,
  status text not null default 'open' check (status in ('open','closed','blocked')),
  linked_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (channel, external_chat_id, source_order_id)
);

create table if not exists public.marketplace_channel_events (
  id uuid primary key default gen_random_uuid(),
  channel text not null,
  external_event_id text not null,
  event_type text not null default 'message',
  processing_status text not null default 'received'
    check (processing_status in ('received','processed','ignored','failed')),
  created_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (channel, external_event_id)
);

create table if not exists public.marketplace_channel_outbox (
  id uuid primary key default gen_random_uuid(),
  channel text not null,
  conversation_id uuid not null references public.marketplace_channel_conversations(id) on delete cascade,
  source_order_id uuid not null references public.marketplace_orders(id) on delete cascade,
  source_message_id uuid references public.marketplace_buyer_inbox_messages(id) on delete set null,
  recipient_external_chat_id text not null,
  message_text text not null check (char_length(btrim(message_text)) between 1 and 3500),
  idempotency_key text not null unique,
  delivery_status text not null default 'queued'
    check (delivery_status in ('queued','sending','sent','failed')),
  attempt_count integer not null default 0,
  last_error_code text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists marketplace_channel_conversations_order_idx
  on public.marketplace_channel_conversations(source_order_id, channel, status);
create index if not exists marketplace_channel_outbox_queue_idx
  on public.marketplace_channel_outbox(delivery_status, created_at)
  where delivery_status in ('queued','failed');
create index if not exists marketplace_channel_events_recent_idx
  on public.marketplace_channel_events(channel, created_at desc);

alter table public.marketplace_channel_identities enable row level security;
alter table public.marketplace_channel_conversations enable row level security;
alter table public.marketplace_channel_events enable row level security;
alter table public.marketplace_channel_outbox enable row level security;

revoke all on public.marketplace_channel_identities from anon, authenticated;
revoke all on public.marketplace_channel_conversations from anon, authenticated;
revoke all on public.marketplace_channel_events from anon, authenticated;
revoke all on public.marketplace_channel_outbox from anon, authenticated;
grant all on public.marketplace_channel_identities to service_role;
grant all on public.marketplace_channel_conversations to service_role;
grant all on public.marketplace_channel_events to service_role;
grant all on public.marketplace_channel_outbox to service_role;
