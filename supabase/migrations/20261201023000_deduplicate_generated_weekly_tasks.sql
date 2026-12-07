create unique index if not exists expert_weekly_tasks_source_unique_idx
 on public.expert_weekly_tasks(expert_profile_id,source_kind,source_id)
 where source_id is not null and source_kind <> 'manual';
