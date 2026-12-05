-- Structural/security regression checks for the Manus catalog lifecycle.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='sarina_manus_catalog_tasks' and column_name='claimed_at'
  ) or not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='sarina_manus_catalog_tasks' and column_name='attempt_count'
  ) or not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='sarina_manus_catalog_tasks' and column_name='external_task_id'
  ) then
    raise exception 'Manus catalog lifecycle columns are missing';
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname='public' and tablename='sarina_manus_catalog_tasks'
      and policyname='sarina_manus_catalog_tasks_owner_status_read' and cmd='SELECT'
  ) then
    raise exception 'Owner-only task status read policy is missing';
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname='public' and tablename='sarina_manus_catalog_tasks'
      and policyname='sarina_manus_catalog_tasks_owner_retry' and cmd='UPDATE'
  ) then
    raise exception 'Consent-bound retry policy is missing';
  end if;
  if not has_column_privilege('authenticated','public.sarina_manus_catalog_tasks','status','SELECT')
     or has_column_privilege('authenticated','public.sarina_manus_catalog_tasks','source_snapshot','SELECT')
     or has_column_privilege('authenticated','public.sarina_manus_catalog_tasks','attempt_count','UPDATE') then
    raise exception 'Catalog task client privileges are broader than intended or incomplete';
  end if;
  if has_table_privilege('anon','public.sarina_manus_catalog_tasks','SELECT')
     or has_table_privilege('anon','public.sarina_manus_catalog_tasks','UPDATE') then
    raise exception 'Anonymous catalog task access unexpectedly granted';
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid='public.sarina_manus_catalog_tasks'::regclass
      and conname='sarina_manus_catalog_tasks_status_check'
      and pg_get_constraintdef(oid) like '%dispatching%'
      and pg_get_constraintdef(oid) like '%dispatch_unknown%'
  ) then
    raise exception 'Manus API dispatch lifecycle statuses are missing';
  end if;
  if not exists (
    select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname='sarina_manus_webhook_events' and c.relrowsecurity
  ) then
    raise exception 'Webhook idempotency ledger must have RLS enabled';
  end if;
  if has_table_privilege('authenticated','public.sarina_manus_webhook_events','SELECT')
     or has_table_privilege('anon','public.sarina_manus_webhook_events','SELECT') then
    raise exception 'Webhook event ledger is exposed to client roles';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='sci_external_missions' and column_name='catalog_task_id'
  ) or not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='sarina_manus_catalog_tasks' and column_name='sci_external_mission_id'
  ) then
    raise exception 'Central SCI mission linkage columns are missing';
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid='public.sci_external_missions'::regclass
      and conname='sci_external_missions_status_check'
      and pg_get_constraintdef(oid) like '%waiting_for_input%'
  ) then
    raise exception 'Central SCI mission lifecycle states are missing';
  end if;
end;
$;
