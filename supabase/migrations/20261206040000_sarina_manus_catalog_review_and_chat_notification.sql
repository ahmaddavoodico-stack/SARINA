-- Add admin review and farmer-companion notification for private Manus catalog drafts.
alter table public.sarina_manus_catalog_tasks
  add column if not exists reviewed_by_user_id uuid references public.users(id) on delete set null,
  add column if not exists reviewed_at timestamptz,
  add column if not exists review_notes text;

alter table public.sarina_companion_notifications
  alter column source_draft_id drop not null,
  add column if not exists source_catalog_task_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname='sarina_companion_notifications_source_catalog_task_id_fkey'
      and conrelid='public.sarina_companion_notifications'::regclass
  ) then
    alter table public.sarina_companion_notifications
      add constraint sarina_companion_notifications_source_catalog_task_id_fkey
      foreign key (source_catalog_task_id)
      references public.sarina_manus_catalog_tasks(id) on delete cascade;
  end if;
end $$;

alter table public.sarina_companion_notifications
  drop constraint if exists sarina_companion_notifications_notification_type_check;
alter table public.sarina_companion_notifications
  add constraint sarina_companion_notifications_notification_type_check
  check (notification_type in ('market_research_result','catalog_result'));

alter table public.sarina_companion_notifications
  drop constraint if exists sarina_companion_notifications_source_exactly_one_check;
alter table public.sarina_companion_notifications
  add constraint sarina_companion_notifications_source_exactly_one_check
  check ((source_draft_id is not null) <> (source_catalog_task_id is not null));

create unique index if not exists sarina_companion_notifications_source_catalog_task_uidx
  on public.sarina_companion_notifications(source_catalog_task_id)
  where source_catalog_task_id is not null;

create or replace function public.admin_list_sarina_manus_catalog_review_queue()
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog','public','private'
as $function$
declare result jsonb;
begin
  if auth.uid() is null or not private.is_sarina_admin() then
    raise exception 'Central administrator access required' using errcode='42501';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'task_id',t.id,
    'produce_offer_id',t.produce_offer_id,
    'seller_id',t.seller_id,
    'farm_id',t.farm_id,
    'seller_name',s.display_name,
    'product_name',p.name,
    'farm_name',f.farm_name,
    'catalog_title',t.catalog_title,
    'catalog_summary',t.catalog_summary,
    'catalog_content',t.catalog_content,
    'quality_notes',t.quality_notes,
    'external_task_url',t.external_task_url,
    'attempt_count',t.attempt_count,
    'created_at',t.created_at,
    'updated_at',t.updated_at
  ) order by t.updated_at desc), '[]'::jsonb)
  into result
  from public.sarina_manus_catalog_tasks t
  left join public.marketplace_sellers s on s.id=t.seller_id
  left join public.marketplace_produce_offers o on o.id=t.produce_offer_id
  left join public.marketplace_products p on p.id=o.product_id
  left join public.farms f on f.id=t.farm_id
  where t.status='draft_ready';

  return jsonb_build_object('pending_catalogs',result);
end;
$function$;

revoke all on function public.admin_list_sarina_manus_catalog_review_queue() from public, anon;
grant execute on function public.admin_list_sarina_manus_catalog_review_queue() to authenticated;

create or replace function public.admin_review_sarina_manus_catalog_task(
  p_task_id uuid,
  p_decision text,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog','public','private'
as $function$
declare
  task_row public.sarina_manus_catalog_tasks%rowtype;
  actor_user_id uuid;
  target_user_id uuid;
  notification_id uuid;
  composed_message text;
  central_status text;
begin
  if auth.uid() is null or not private.is_sarina_admin() then
    raise exception 'Central administrator access required' using errcode='42501';
  end if;
  if p_decision not in ('approved','revision_requested','rejected') then
    raise exception 'Unsupported catalog review decision' using errcode='22023';
  end if;

  select * into task_row
  from public.sarina_manus_catalog_tasks
  where id=p_task_id
  for update;
  if not found then raise exception 'MANUS_CATALOG_TASK_NOT_FOUND' using errcode='P0002'; end if;
  if task_row.status <> 'draft_ready' then
    raise exception 'MANUS_CATALOG_TASK_NOT_READY_FOR_REVIEW' using errcode='22023';
  end if;

  select id into actor_user_id from public.users where auth_user_id=auth.uid() limit 1;
  if actor_user_id is null then raise exception 'ADMINISTRATOR_PROFILE_NOT_FOUND' using errcode='P0002'; end if;

  select owner_user_id into target_user_id
  from public.marketplace_sellers
  where id=task_row.seller_id;
  if target_user_id is null or target_user_id <> task_row.owner_user_id then
    raise exception 'CATALOG_OWNER_LINK_INVALID' using errcode='42501';
  end if;

  update public.sarina_manus_catalog_tasks
  set status=p_decision,
      reviewed_by_user_id=actor_user_id,
      reviewed_at=now(),
      review_notes=left(nullif(trim(coalesce(p_notes,'')),''),2000),
      updated_at=now()
  where id=p_task_id;

  central_status := case
    when p_decision='approved' then 'accepted'
    when p_decision='rejected' then 'rejected'
    else 'awaiting_report'
  end;
  if task_row.sci_external_mission_id is not null then
    update public.sci_external_missions
    set status=central_status,updated_at=now()
    where id=task_row.sci_external_mission_id;
  end if;

  composed_message := case
    when p_decision='approved' then 'کاتالوگ محصول شما پس از بررسی SARINA تأیید شد.'
    when p_decision='revision_requested' then 'کاتالوگ محصول شما بررسی شد و برای تکمیل به اصلاح نیاز دارد.'
    else 'کاتالوگ محصول شما پس از بررسی SARINA تأیید نشد.'
  end
  || E'\n\nعنوان کاتالوگ: ' || coalesce(nullif(task_row.catalog_title,''),'بدون عنوان')
  || case when coalesce(task_row.catalog_summary,'')<>'' then E'\n\n' || left(task_row.catalog_summary,4000) else '' end
  || case when coalesce(p_notes,'')<>'' then E'\n\nیادداشت بررسی: ' || left(trim(p_notes),2000) else '' end
  || E'\n\nاین کاتالوگ تا زمان تأیید و اقدام جداگانه شما منتشر نمی‌شود و SARINA بدون اجازه شما با خریدار تماس نمی‌گیرد.';

  insert into public.sarina_companion_notifications(
    recipient_user_id,source_draft_id,source_catalog_task_id,notification_type,title,message_text,payload
  )
  values(
    target_user_id,null,p_task_id,'catalog_result',
    case when p_decision='approved' then 'کاتالوگ محصول تأیید شد' else 'نتیجه بررسی کاتالوگ محصول' end,
    composed_message,
    jsonb_build_object(
      'produce_offer_id',task_row.produce_offer_id,
      'catalog_title',task_row.catalog_title,
      'catalog_summary',task_row.catalog_summary,
      'review_status',p_decision,
      'review_notes',left(nullif(trim(coalesce(p_notes,'')),''),2000)
    )
  )
  on conflict (source_catalog_task_id) where source_catalog_task_id is not null
  do update set
    recipient_user_id=excluded.recipient_user_id,
    notification_type=excluded.notification_type,
    title=excluded.title,
    message_text=excluded.message_text,
    payload=excluded.payload,
    read_at=null,
    created_at=now()
  returning id into notification_id;

  insert into public.sarina_admin_audit_logs(
    actor_user_id,target_user_id,action,before_state,after_state
  ) values (
    actor_user_id,target_user_id,'manus_catalog_review',
    jsonb_build_object('task_id',p_task_id,'status',task_row.status,'catalog_title',task_row.catalog_title),
    jsonb_build_object('task_id',p_task_id,'status',p_decision,'review_notes',left(nullif(trim(coalesce(p_notes,'')),''),2000))
  );

  return jsonb_build_object(
    'success',true,'task_id',p_task_id,'status',p_decision,
    'notification_created',true,'notification_id',notification_id
  );
end;
$function$;

revoke all on function public.admin_review_sarina_manus_catalog_task(uuid,text,text) from public, anon;
grant execute on function public.admin_review_sarina_manus_catalog_task(uuid,text,text) to authenticated;
