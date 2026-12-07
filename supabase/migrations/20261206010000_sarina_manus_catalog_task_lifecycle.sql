-- Add truthful lifecycle metadata and owner-only status visibility for Manus catalog work.
alter table public.sarina_manus_catalog_tasks
  add column if not exists claimed_at timestamptz,
  add column if not exists last_activity_at timestamptz,
  add column if not exists attempt_count integer not null default 0,
  add column if not exists external_task_id text,
  add column if not exists external_task_url text,
  add column if not exists error_code text,
  add column if not exists error_message text;

alter table public.sarina_manus_catalog_tasks
  add constraint sarina_manus_catalog_attempt_count_nonnegative
  check (attempt_count >= 0);

alter table public.sarina_manus_catalog_tasks
  add constraint sarina_manus_catalog_external_url_https
  check (external_task_url is null or external_task_url ~ '^https://');

create index if not exists sarina_manus_catalog_tasks_owner_status_idx
  on public.sarina_manus_catalog_tasks(owner_user_id, produce_offer_id, updated_at desc);

drop policy if exists sarina_manus_catalog_tasks_owner_status_read on public.sarina_manus_catalog_tasks;
create policy sarina_manus_catalog_tasks_owner_status_read
  on public.sarina_manus_catalog_tasks
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.marketplace_sellers s
      join public.users u on u.id = s.owner_user_id
      where s.id = sarina_manus_catalog_tasks.seller_id
        and u.auth_user_id = (select auth.uid())
    )
  );

grant select (
  id, produce_offer_id, status, catalog_title, catalog_summary, quality_notes,
  created_at, updated_at, claimed_at, last_activity_at, attempt_count,
  external_task_id, external_task_url, error_code, error_message, completed_at
) on public.sarina_manus_catalog_tasks to authenticated;

comment on column public.sarina_manus_catalog_tasks.claimed_at is
  'Set only when an authenticated Manus MCP get_catalog_production_task call atomically claims the task.';
comment on column public.sarina_manus_catalog_tasks.external_task_id is
  'Provider task identifier supplied by Manus after external execution is created; null means no provider task was registered.';
comment on column public.sarina_manus_catalog_tasks.last_activity_at is
  'Last verified Manus MCP activity for this specific catalog task.';
