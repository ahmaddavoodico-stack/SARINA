alter table public.expert_weekly_tasks
 add column if not exists original_due_at timestamptz,
 add column if not exists rescheduled_at timestamptz;
comment on column public.expert_weekly_tasks.original_due_at is 'First due date retained when a late task is moved to a new working slot.';
comment on column public.expert_weekly_tasks.rescheduled_at is 'Timestamp of the latest automatic or manual carry-forward to a new working slot.';
