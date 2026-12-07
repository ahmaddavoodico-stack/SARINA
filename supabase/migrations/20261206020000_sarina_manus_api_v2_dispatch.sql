-- Add official Manus API v2 dispatch and webhook lifecycle states.
alter table public.sarina_manus_catalog_tasks
  add column if not exists dispatch_requested_at timestamptz,
  add column if not exists dispatched_at timestamptz,
  add column if not exists provider_status text,
  add column if not exists provider_message text,
  add column if not exists provider_stop_reason text;

alter table public.sarina_manus_catalog_tasks
  drop constraint if exists sarina_manus_catalog_tasks_status_check;

alter table public.sarina_manus_catalog_tasks
  add constraint sarina_manus_catalog_tasks_status_check
  check (status in (
    'queued','dispatching','dispatched','in_progress','waiting_for_input',
    'awaiting_draft','dispatch_unknown','draft_ready','revision_requested',
    'approved','rejected','failed'
  ));

create index if not exists sarina_manus_catalog_tasks_external_task_idx
  on public.sarina_manus_catalog_tasks(external_task_id)
  where external_task_id is not null;

grant select (
  dispatch_requested_at, dispatched_at, provider_status,
  provider_message, provider_stop_reason
) on public.sarina_manus_catalog_tasks to authenticated;

create table if not exists public.sarina_manus_webhook_events (
  event_id text primary key,
  event_type text not null,
  external_task_id text,
  received_at timestamptz not null default now()
);
alter table public.sarina_manus_webhook_events enable row level security;
revoke all on public.sarina_manus_webhook_events from public, anon, authenticated;
grant select, insert on public.sarina_manus_webhook_events to service_role;

comment on column public.sarina_manus_catalog_tasks.dispatched_at is
  'Timestamp returned by the official Manus API task.create call; distinct from confirmed running status.';
comment on column public.sarina_manus_catalog_tasks.provider_status is
  'Latest verified Manus API task state (running, waiting, stopped, or error).';
comment on table public.sarina_manus_webhook_events is
  'Idempotency ledger for cryptographically verified Manus API v2 webhook deliveries.';
