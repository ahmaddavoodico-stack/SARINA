-- SARINA Estimation Engine: durable, owner-scoped records for validated estimates.
-- Writes are performed only by trusted server-side code using the Supabase service role.
begin;

create table if not exists public.sarina_estimates (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.users(id) on delete cascade,
  farm_id uuid references public.farms(id) on delete set null,
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  assistant_message_id uuid not null references public.ai_messages(id) on delete cascade,
  ordinal smallint not null check (ordinal between 0 and 5),
  schema_version text not null default 'SARINA_ESTIMATE_V1'
    check (schema_version = 'SARINA_ESTIMATE_V1'),
  domain text not null check (length(btrim(domain)) between 1 and 60),
  subject text not null check (length(btrim(subject)) between 1 and 180),
  metric text not null check (length(btrim(metric)) between 1 and 100),
  estimate_kind text not null check (estimate_kind in (
    'model_estimate','calculation','farm_record','external_observation','research_report','expert_assessment'
  )),
  status text not null check (status in (
    'indicative','calculated','observed','verified','needs_confirmation'
  )),
  value numeric,
  range_min numeric,
  range_max numeric,
  unit text not null check (length(btrim(unit)) between 1 and 50),
  currency_code text check (currency_code is null or currency_code ~ '^[A-Z]{3}$'),
  currency_display_unit text,
  region text,
  as_of_date date,
  source_name text,
  source_url text check (source_url is null or source_url ~ '^https://'),
  confidence text not null check (confidence in ('low','medium','high')),
  assumptions jsonb not null default '[]'::jsonb check (jsonb_typeof(assumptions) = 'array'),
  limitations jsonb not null default '[]'::jsonb check (jsonb_typeof(limitations) = 'array'),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  created_at timestamptz not null default now(),
  constraint sarina_estimates_value_or_range_check
    check (value is not null or (range_min is not null and range_max is not null)),
  constraint sarina_estimates_range_check
    check (
      (range_min is null and range_max is null)
      or (range_min is not null and range_max is not null and range_min <= range_max)
    ),
  constraint sarina_estimates_assistant_ordinal_unique unique (assistant_message_id, ordinal),
  constraint sarina_estimates_model_estimate_guard
    check (estimate_kind <> 'model_estimate' or (status = 'indicative' and confidence <> 'high')),
  constraint sarina_estimates_calculation_guard
    check (estimate_kind <> 'calculation' or status <> 'verified'),
  constraint sarina_estimates_research_provenance_guard
    check (
      estimate_kind not in ('external_observation','research_report')
      or (source_name is not null and source_url is not null and as_of_date is not null)
    )
);

create index if not exists sarina_estimates_owner_created_idx
  on public.sarina_estimates(owner_user_id, created_at desc);
create index if not exists sarina_estimates_farm_metric_created_idx
  on public.sarina_estimates(farm_id, metric, created_at desc)
  where farm_id is not null;
create index if not exists sarina_estimates_conversation_created_idx
  on public.sarina_estimates(conversation_id, created_at desc);

alter table public.sarina_estimates enable row level security;
revoke all on public.sarina_estimates from anon, authenticated;
grant select on public.sarina_estimates to authenticated;

drop policy if exists sarina_estimates_owner_read on public.sarina_estimates;
create policy sarina_estimates_owner_read
  on public.sarina_estimates
  for select to authenticated
  using (exists (
    select 1
    from public.users u
    where u.id = owner_user_id
      and u.auth_user_id = (select auth.uid())
  ));

comment on table public.sarina_estimates is
  'Validated SARINA_ESTIMATE_V1 records with provenance, units, uncertainty and conversation linkage. Authenticated owners have read-only access; trusted server-side code performs writes.';
comment on column public.sarina_estimates.payload is
  'Canonical sanitized SARINA_ESTIMATE_V1 object; structured columns support filtering and reporting.';

commit;
