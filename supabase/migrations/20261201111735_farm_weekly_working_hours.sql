create table if not exists public.farm_weekly_working_hours (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  week_start_date date not null check (extract(dow from week_start_date) = 6),
  weekday_index smallint not null check (weekday_index between 0 and 6),
  is_working_day boolean not null default false,
  start_time time without time zone,
  end_time time without time zone,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (farm_id, week_start_date, weekday_index),
  check (
    (is_working_day and start_time is not null and end_time is not null and end_time > start_time)
    or
    (not is_working_day and start_time is null and end_time is null)
  )
);

create index if not exists farm_weekly_working_hours_week_idx
  on public.farm_weekly_working_hours (farm_id, week_start_date);

alter table public.farm_weekly_working_hours enable row level security;

grant select, insert, update, delete on public.farm_weekly_working_hours to authenticated;

drop policy if exists farm_weekly_hours_owner_all on public.farm_weekly_working_hours;
create policy farm_weekly_hours_owner_all
  on public.farm_weekly_working_hours
  for all to authenticated
  using (
    exists (
      select 1
      from public.farms f
      join public.users u on u.id = f.owner_user_id
      where f.id = farm_weekly_working_hours.farm_id
        and u.auth_user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.farms f
      join public.users u on u.id = f.owner_user_id
      where f.id = farm_weekly_working_hours.farm_id
        and u.auth_user_id = (select auth.uid())
    )
  );

drop policy if exists farm_weekly_hours_active_expert_read on public.farm_weekly_working_hours;
create policy farm_weekly_hours_active_expert_read
  on public.farm_weekly_working_hours
  for select to authenticated
  using (public.is_current_user_active_expert_for_farm(farm_id));
