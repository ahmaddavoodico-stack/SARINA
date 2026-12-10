-- Idempotent, private Manus market-research missions initiated from the farmer conversation.
-- Only minimized crop/product facts are shared; no farm identity or private conversation history.
create table if not exists public.sarina_manus_market_research_requests (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.users(id) on delete cascade,
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  request_key text not null unique check (char_length(request_key) between 16 and 160),
  product_name text not null check (char_length(product_name) between 1 and 160),
  variety text check (variety is null or char_length(variety) <= 160),
  target_markets text[] not null default '{}',
  quantity numeric check (quantity is null or quantity >= 0),
  unit text check (unit is null or char_length(unit) <= 40),
  quality_notes text check (quality_notes is null or char_length(quality_notes) <= 500),
  status text not null default 'queued'
    check (status in ('queued','dispatching','dispatched','dispatch_unknown','report_received','presented','failed','unavailable')),
  external_task_id text unique,
  external_task_url text check (external_task_url is null or external_task_url like 'https://%'),
  external_mission_id uuid references public.sci_external_missions(id) on delete set null,
  report_draft_id uuid references public.sarina_manus_market_research_drafts(id) on delete set null,
  error_code text,
  created_at timestamptz not null default now(),
  dispatched_at timestamptz,
  report_received_at timestamptz,
  presented_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists sarina_manus_market_research_owner_status_idx
  on public.sarina_manus_market_research_requests(owner_user_id,status,created_at desc);
create index if not exists sarina_manus_market_research_conversation_idx
  on public.sarina_manus_market_research_requests(conversation_id,created_at desc);
alter table public.sarina_manus_market_research_requests enable row level security;
revoke all on public.sarina_manus_market_research_requests from public, anon, authenticated;
grant select,insert,update on public.sarina_manus_market_research_requests to service_role;
comment on table public.sarina_manus_market_research_requests is
  'Private idempotent dispatch and delivery ledger for crop-level Manus market research requested in SARINA farmer conversations. Contains no farm identity or private chat transcript.';
