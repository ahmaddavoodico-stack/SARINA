drop index if exists public.sci_external_missions_catalog_task_uidx;
create index if not exists sci_external_missions_catalog_task_idx
  on public.sci_external_missions(catalog_task_id)
  where catalog_task_id is not null;
