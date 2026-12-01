create table if not exists public.specialist_secretary_learning_events (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  insight_key text not null check (length(btrim(insight_key)) between 3 and 120),
  source_fingerprint text not null check (length(btrim(source_fingerprint)) between 8 and 180),
  event_type text not null check (event_type in ('decision','outcome')),
  decision_event_id uuid null references public.specialist_secretary_learning_events(id) on delete restrict,
  decision text null check (decision is null or decision in ('accepted','rejected','deferred','needs_more_info')),
  outcome text null check (outcome is null or outcome in ('positive','no_effect','negative','mixed','not_observed')),
  insight_title text not null check (length(btrim(insight_title)) between 3 and 240),
  reason text not null check (length(btrim(reason)) between 3 and 2000),
  evidence_snapshot jsonb not null default '{}'::jsonb,
  suggested_next_step text not null check (length(btrim(suggested_next_step)) between 3 and 1200),
  note text null check (note is null or length(note) <= 2000),
  reviewer_user_id uuid not null references public.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint specialist_secretary_learning_event_shape check (
    (event_type = 'decision' and decision is not null and outcome is null and decision_event_id is null)
    or
    (event_type = 'outcome' and decision is null and outcome is not null and decision_event_id is not null)
  ),
  constraint specialist_secretary_learning_rejection_note check (
    event_type <> 'decision' or decision <> 'rejected' or length(btrim(coalesce(note,''))) >= 5
  ),
  constraint specialist_secretary_learning_outcome_note check (
    event_type <> 'outcome' or length(btrim(coalesce(note,''))) >= 5
  ),
  constraint specialist_secretary_learning_evidence_size check (
    jsonb_typeof(evidence_snapshot) = 'object' and octet_length(evidence_snapshot::text) <= 16000
  )
);

create unique index if not exists specialist_secretary_learning_one_decision_idx
  on public.specialist_secretary_learning_events(farm_id, insight_key, source_fingerprint)
  where event_type = 'decision';
create index if not exists specialist_secretary_learning_farm_recent_idx
  on public.specialist_secretary_learning_events(farm_id, created_at desc);

alter table public.specialist_secretary_learning_events enable row level security;

drop policy if exists specialist_secretary_learning_expert_read on public.specialist_secretary_learning_events;
create policy specialist_secretary_learning_expert_read
  on public.specialist_secretary_learning_events
  for select to authenticated
  using (public.is_current_user_active_expert_for_farm(farm_id));

drop policy if exists specialist_secretary_learning_expert_insert on public.specialist_secretary_learning_events;
create policy specialist_secretary_learning_expert_insert
  on public.specialist_secretary_learning_events
  for insert to authenticated
  with check (
    reviewer_user_id = public.current_sarina_user_id()
    and public.is_current_user_active_expert_for_farm(farm_id)
    and (
      (event_type = 'decision' and decision_event_id is null)
      or
      (event_type = 'outcome' and exists (
        select 1
        from public.specialist_secretary_learning_events parent
        where parent.id = decision_event_id
          and parent.event_type = 'decision'
          and parent.farm_id = specialist_secretary_learning_events.farm_id
          and parent.insight_key = specialist_secretary_learning_events.insight_key
          and parent.source_fingerprint = specialist_secretary_learning_events.source_fingerprint
          and parent.reviewer_user_id = public.current_sarina_user_id()
      ))
    )
  );

revoke all on public.specialist_secretary_learning_events from anon, authenticated;
grant select, insert on public.specialist_secretary_learning_events to authenticated;
comment on table public.specialist_secretary_learning_events is
  'Append-only expert feedback and outcome evidence for SARINA secretary insights. Expert decisions and observed farm outcomes are separate events; neither is treated as ground truth by itself.';
