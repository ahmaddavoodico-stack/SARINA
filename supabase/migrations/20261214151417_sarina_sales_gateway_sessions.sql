create table private.sales_gateway_sessions (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in ('web', 'bale')),
  session_token_hash text not null unique
    check (session_token_hash ~ '^[0-9a-f]{64}$'),
  status text not null default 'active'
    check (status in ('active', 'closed', 'revoked', 'expired')),
  conversation_state text not null default 'welcome'
    check (conversation_state in (
      'welcome','discovery','qualification','matching','recommendation',
      'quote_request','human_handoff','follow_up','closed'
    )),
  profile jsonb not null default '{}'::jsonb
    check (jsonb_typeof(profile) = 'object'),
  attribution jsonb not null default '{}'::jsonb
    check (jsonb_typeof(attribution) = 'object'),
  data_processing_consent_at timestamptz not null,
  follow_up_consent_at timestamptz,
  consent_version text not null check (length(consent_version) between 1 and 40),
  expires_at timestamptz not null default (now() + interval '30 days'),
  last_activity_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz,
  revoked_at timestamptz,
  constraint sales_gateway_session_lifecycle_check check (
    (status <> 'closed' or closed_at is not null)
    and (status <> 'revoked' or revoked_at is not null)
  )
);

create index sales_gateway_sessions_active_expiry_idx
  on private.sales_gateway_sessions (expires_at)
  where status = 'active';
create index sales_gateway_sessions_channel_activity_idx
  on private.sales_gateway_sessions (channel, last_activity_at desc);

create table private.sales_gateway_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null
    references private.sales_gateway_sessions(id) on delete cascade,
  direction text not null check (direction in ('inbound', 'outbound', 'system')),
  actor text not null check (actor in ('customer', 'assistant', 'human_agent', 'system')),
  content text not null check (length(content) between 1 and 4000),
  external_message_id text,
  idempotency_key text,
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  constraint sales_gateway_message_direction_actor_check check (
    (direction = 'inbound' and actor = 'customer')
    or (direction = 'outbound' and actor in ('assistant','human_agent'))
    or (direction = 'system' and actor = 'system')
  ),
  constraint sales_gateway_message_idempotency_length check (
    idempotency_key is null or length(idempotency_key) between 8 and 128
  ),
  constraint sales_gateway_message_external_id_length check (
    external_message_id is null or length(external_message_id) between 1 and 160
  )
);

create unique index sales_gateway_messages_idempotency_uidx
  on private.sales_gateway_messages (session_id, idempotency_key)
  where idempotency_key is not null;
create unique index sales_gateway_messages_external_uidx
  on private.sales_gateway_messages (session_id, external_message_id)
  where external_message_id is not null;
create index sales_gateway_messages_session_created_idx
  on private.sales_gateway_messages (session_id, created_at);

alter table private.sales_gateway_sessions enable row level security;
alter table private.sales_gateway_messages enable row level security;

revoke all on table private.sales_gateway_sessions from public, anon, authenticated;
revoke all on table private.sales_gateway_messages from public, anon, authenticated;
grant usage on schema private to service_role;
grant select, insert, update, delete on table private.sales_gateway_sessions to service_role;
grant select, insert, update, delete on table private.sales_gateway_messages to service_role;
