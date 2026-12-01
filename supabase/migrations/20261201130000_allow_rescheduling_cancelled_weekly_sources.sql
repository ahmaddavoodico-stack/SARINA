-- Cancelling a weekly task cancels its scheduled instance, not the underlying source.
-- Keep completed tasks unique, but allow a cancelled source task to be scheduled again.
drop index if exists public.expert_weekly_tasks_source_unique_idx;
create unique index expert_weekly_tasks_source_unique_idx
 on public.expert_weekly_tasks(expert_profile_id,source_kind,source_id)
 where source_id is not null
   and source_kind <> 'manual'
   and status <> 'cancelled';
comment on index public.expert_weekly_tasks_source_unique_idx is
 'One non-cancelled generated task per source and specialist; cancelled schedule instances remain as history and may be rescheduled.';
