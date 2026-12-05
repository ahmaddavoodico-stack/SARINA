-- Link Manus API executions to the central SCI external mission registry.
alter table public.sarina_manus_catalog_tasks
  add column if not exists sci_external_mission_id uuid;

alter table public.sci_external_missions
  add column if not exists catalog_task_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname='sarina_manus_catalog_sci_mission_fk'
      and conrelid='public.sarina_manus_catalog_tasks'::regclass
  ) then
    alter table public.sarina_manus_catalog_tasks
      add constraint sarina_manus_catalog_sci_mission_fk
      foreign key (sci_external_mission_id)
      references public.sci_external_missions(id) on delete set null;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname='sci_external_missions_catalog_task_fk'
      and conrelid='public.sci_external_missions'::regclass
  ) then
    alter table public.sci_external_missions
      add constraint sci_external_missions_catalog_task_fk
      foreign key (catalog_task_id)
      references public.sarina_manus_catalog_tasks(id) on delete set null;
  end if;
end $$;

create unique index if not exists sci_external_missions_catalog_task_uidx
  on public.sci_external_missions(catalog_task_id)
  where catalog_task_id is not null;

alter table public.sci_external_missions
  drop constraint if exists sci_external_missions_status_check;

alter table public.sci_external_missions
  add constraint sci_external_missions_status_check
  check (status = any (array[
    'submitted_external','awaiting_report','waiting_for_input','stopped',
    'draft_received','owner_review','accepted','rejected','failed'
  ]));

comment on column public.sci_external_missions.catalog_task_id is
  'Links a Manus API external mission to the private SARINA produce catalog task that initiated it.';
comment on column public.sarina_manus_catalog_tasks.sci_external_mission_id is
  'Central SCI external mission registry record for this Manus API execution.';
