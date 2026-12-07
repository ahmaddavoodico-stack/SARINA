-- Unified specialist weekly task planner.
-- Farm observations, visit evidence and expert reports remain in the single farm case record.
create table if not exists public.expert_weekly_tasks (
 id uuid primary key default gen_random_uuid(),
 expert_profile_id uuid not null references public.expert_profiles(id) on delete cascade,
 request_id uuid references public.expert_requests(id) on delete set null,
 farm_id uuid references public.farms(id) on delete set null,
 task_type text not null default 'follow_up' check (task_type in ('farm_visit','case_review','follow_up','farmer_response','report','contract_follow_up','administrative')),
 title text not null check (length(btrim(title)) between 3 and 180),
 description text check (description is null or length(description) <= 4000),
 priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
 status text not null default 'planned' check (status in ('planned','in_progress','waiting','overdue','completed','cancelled')),
 scheduled_start timestamptz,
 scheduled_end timestamptz,
 due_at timestamptz,
 estimated_minutes integer not null default 30 check (estimated_minutes between 5 and 1440),
 source_kind text not null default 'manual' check (source_kind in ('manual','expert_request','recommendation','farm_visit','system')),
 source_id uuid,
 completion_note text check (completion_note is null or length(completion_note) <= 2000),
 created_by_user_id uuid not null references public.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 completed_at timestamptz,
 constraint expert_weekly_tasks_schedule_order check (scheduled_end is null or scheduled_start is null or scheduled_end > scheduled_start)
);
create index if not exists expert_weekly_tasks_owner_schedule_idx on public.expert_weekly_tasks(expert_profile_id, scheduled_start, due_at) where status <> 'cancelled';
create index if not exists expert_weekly_tasks_case_idx on public.expert_weekly_tasks(request_id) where request_id is not null;
create index if not exists expert_weekly_tasks_source_idx on public.expert_weekly_tasks(source_kind, source_id) where source_id is not null;
alter table public.expert_weekly_tasks enable row level security;
drop policy if exists expert_weekly_tasks_owner_read on public.expert_weekly_tasks;
create policy expert_weekly_tasks_owner_read on public.expert_weekly_tasks for select to authenticated using (
 exists (select 1 from public.expert_profiles ep where ep.id=expert_weekly_tasks.expert_profile_id and ep.user_id=public.current_sarina_user_id())
);
drop policy if exists expert_weekly_tasks_owner_insert on public.expert_weekly_tasks;
create policy expert_weekly_tasks_owner_insert on public.expert_weekly_tasks for insert to authenticated with check (
 created_by_user_id=public.current_sarina_user_id()
 and exists (select 1 from public.expert_profiles ep where ep.id=expert_weekly_tasks.expert_profile_id and ep.user_id=public.current_sarina_user_id() and ep.verification_status='verified')
 and (request_id is null or exists (select 1 from public.expert_requests er where er.id=expert_weekly_tasks.request_id and (er.assigned_expert_profile_id=expert_weekly_tasks.expert_profile_id or exists(select 1 from public.expert_request_assignments a where a.request_id=er.id and a.expert_profile_id=expert_weekly_tasks.expert_profile_id and a.assignment_status='accepted'))))
);
drop policy if exists expert_weekly_tasks_owner_update on public.expert_weekly_tasks;
create policy expert_weekly_tasks_owner_update on public.expert_weekly_tasks for update to authenticated using (
 exists (select 1 from public.expert_profiles ep where ep.id=expert_weekly_tasks.expert_profile_id and ep.user_id=public.current_sarina_user_id() and ep.verification_status='verified')
) with check (
 exists (select 1 from public.expert_profiles ep where ep.id=expert_weekly_tasks.expert_profile_id and ep.user_id=public.current_sarina_user_id() and ep.verification_status='verified')
);
comment on table public.expert_weekly_tasks is 'Unified specialist weekly work planner. Execution evidence and observations remain in the single farm case record; this table stores task scheduling only.';
comment on column public.expert_availability.working_hours is 'Specialist-declared active weekdays and working time windows used by the weekly planner.';
