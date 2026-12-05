-- Security and schema regression checks for private Manus catalog review.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='sarina_manus_catalog_tasks' and column_name='reviewed_at'
  ) or not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='sarina_manus_catalog_tasks' and column_name='review_notes'
  ) then
    raise exception 'Catalog review audit fields are missing';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='sarina_companion_notifications' and column_name='source_catalog_task_id'
  ) then
    raise exception 'Catalog notification source link is missing';
  end if;
  if exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='sarina_companion_notifications'
      and column_name='source_draft_id' and is_nullable='NO'
  ) then
    raise exception 'Market research source must remain nullable for catalog notifications';
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid='public.sarina_companion_notifications'::regclass
      and conname='sarina_companion_notifications_notification_type_check'
      and pg_get_constraintdef(oid) like '%catalog_result%'
  ) then
    raise exception 'Catalog notification type is not allowed';
  end if;
  if not has_function_privilege('authenticated','public.admin_list_sarina_manus_catalog_review_queue()','EXECUTE')
     or not has_function_privilege('authenticated','public.admin_review_sarina_manus_catalog_task(uuid,text,text)','EXECUTE') then
    raise exception 'Authenticated admin review RPC grants are missing';
  end if;
  if has_function_privilege('anon','public.admin_list_sarina_manus_catalog_review_queue()','EXECUTE')
     or has_function_privilege('anon','public.admin_review_sarina_manus_catalog_task(uuid,text,text)','EXECUTE') then
    raise exception 'Anonymous users can execute admin catalog review RPCs';
  end if;
  if has_table_privilege('authenticated','public.sarina_companion_notifications','INSERT') then
    raise exception 'Client-side notification insertion must remain disabled';
  end if;
end;
$$;
