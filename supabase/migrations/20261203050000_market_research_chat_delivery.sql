-- Deliver approved Manus market research directly to the seller's SARINA companion chat.
create table if not exists public.sarina_companion_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_user_id uuid not null references public.users(id) on delete cascade,
  source_draft_id uuid not null unique references public.sarina_manus_market_research_drafts(id) on delete cascade,
  notification_type text not null default 'market_research_result'
    check (notification_type = 'market_research_result'),
  title text not null check (char_length(title) between 1 and 200),
  message_text text not null check (char_length(message_text) between 1 and 8000),
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists sarina_companion_notifications_unread_idx
  on public.sarina_companion_notifications(recipient_user_id, created_at desc)
  where read_at is null;
alter table public.sarina_companion_notifications enable row level security;
revoke all on public.sarina_companion_notifications from public, anon;
grant select, update on public.sarina_companion_notifications to authenticated;
grant all on public.sarina_companion_notifications to service_role;
drop policy if exists sarina_companion_notifications_owner_read on public.sarina_companion_notifications;
create policy sarina_companion_notifications_owner_read
  on public.sarina_companion_notifications for select to authenticated
  using (exists (
    select 1 from public.users u
    where u.id = recipient_user_id and u.auth_user_id = (select auth.uid())
  ));
drop policy if exists sarina_companion_notifications_owner_mark_read on public.sarina_companion_notifications;
create policy sarina_companion_notifications_owner_mark_read
  on public.sarina_companion_notifications for update to authenticated
  using (exists (
    select 1 from public.users u
    where u.id = recipient_user_id and u.auth_user_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.users u
    where u.id = recipient_user_id and u.auth_user_id = (select auth.uid())
  ));

create or replace function public.admin_list_sarina_market_research_drafts()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare result jsonb;
begin
  if not public.is_sarina_admin() then
    raise exception 'ADMIN_ACCESS_REQUIRED' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(to_jsonb(d) order by d.created_at desc), '[]'::jsonb)
    into result
  from (
    select id, title, market_scope, summary, findings, sources, recommendations,
           status, created_at, produce_offer_id
    from public.sarina_manus_market_research_drafts
    order by created_at desc
    limit 100
  ) d;
  return result;
end;
$$;
revoke all on function public.admin_list_sarina_market_research_drafts() from public, anon;
grant execute on function public.admin_list_sarina_market_research_drafts() to authenticated;

create or replace function public.admin_review_sarina_market_research_draft(
  p_draft_id uuid,
  p_decision text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  draft_row public.sarina_manus_market_research_drafts%rowtype;
  target_user_id uuid;
  notification_id uuid;
  composed_message text;
begin
  if not public.is_sarina_admin() then
    raise exception 'ADMIN_ACCESS_REQUIRED' using errcode = '42501';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'INVALID_DECISION' using errcode = '22023';
  end if;
  select * into draft_row
  from public.sarina_manus_market_research_drafts
  where id = p_draft_id
  for update;
  if not found then raise exception 'MARKET_RESEARCH_DRAFT_NOT_FOUND' using errcode = 'P0002'; end if;
  if draft_row.status <> 'pending_review' then
    raise exception 'MARKET_RESEARCH_DRAFT_ALREADY_REVIEWED' using errcode = '22023';
  end if;
  if p_decision = 'rejected' then
    update public.sarina_manus_market_research_drafts set status = 'rejected' where id = p_draft_id;
    return jsonb_build_object('ok', true, 'status', 'rejected', 'notification_created', false);
  end if;
  if draft_row.produce_offer_id is null then
    raise exception 'PRODUCE_OFFER_LINK_REQUIRED' using errcode = '22023';
  end if;
  select s.owner_user_id into target_user_id
  from public.marketplace_produce_offers o
  join public.marketplace_sellers s on s.id = o.seller_id
  join public.marketplace_manus_offer_briefs b on b.offer_id = o.id and b.seller_id = s.id
  where o.id = draft_row.produce_offer_id and b.status = 'shared';
  if target_user_id is null then
    raise exception 'ACTIVE_FARMER_CONSENT_OR_SELLER_NOT_FOUND' using errcode = '42501';
  end if;
  composed_message :=
    'گزارش مشتری‌یابی محصول شما آماده است.' || E'\n\n' ||
    'بازار هدف: ' || draft_row.market_scope || E'\n\n' ||
    draft_row.summary ||
    case when jsonb_array_length(draft_row.findings) > 0
      then E'\n\nیافته‌های مهم:\n• ' || (
        select string_agg(value, E'\n• ')
        from jsonb_array_elements_text(draft_row.findings)
      ) else '' end ||
    case when jsonb_array_length(draft_row.recommendations) > 0
      then E'\n\nاقدام‌های پیشنهادی:\n• ' || (
        select string_agg(value, E'\n• ')
        from jsonb_array_elements_text(draft_row.recommendations)
      ) else '' end ||
    E'\n\nاین گزارش فرصت‌های احتمالی را نشان می‌دهد؛ هنوز هیچ مشتری‌ای از طرف شما تماس گرفته نشده و هیچ قیمت یا معامله‌ای قطعی نشده است.';
  insert into public.sarina_companion_notifications
    (recipient_user_id, source_draft_id, notification_type, title, message_text, payload)
  values
    (target_user_id, draft_row.id, 'market_research_result',
     'نتیجه بازاریابی محصول شما', composed_message,
     jsonb_build_object('market_scope', draft_row.market_scope, 'findings', draft_row.findings,
                        'sources', draft_row.sources, 'recommendations', draft_row.recommendations,
                        'produce_offer_id', draft_row.produce_offer_id))
  on conflict (source_draft_id) do update
    set recipient_user_id = excluded.recipient_user_id,
        title = excluded.title,
        message_text = excluded.message_text,
        payload = excluded.payload
  returning id into notification_id;
  update public.sarina_manus_market_research_drafts set status = 'approved' where id = p_draft_id;
  return jsonb_build_object('ok', true, 'status', 'approved',
                            'notification_created', true, 'notification_id', notification_id);
end;
$$;
revoke all on function public.admin_review_sarina_market_research_draft(uuid, text) from public, anon;
grant execute on function public.admin_review_sarina_market_research_draft(uuid, text) to authenticated;
