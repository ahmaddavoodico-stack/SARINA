create or replace function public.sarina_sales_gateway_seller_reply(
  p_lead_id uuid,
  p_message text,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session private.sales_gateway_sessions%rowtype;
  v_seller_id uuid;
  v_count integer;
  v_message_id uuid;
begin
  if auth.uid() is null
     or p_message is null
     or pg_catalog.length(pg_catalog.btrim(p_message)) < 1
     or pg_catalog.length(p_message) > 3000
     or p_idempotency_key is null
     or p_idempotency_key !~ '^[A-Za-z0-9._:-]{8,128}$' then
    return pg_catalog.jsonb_build_object('ok', false, 'status', 400, 'error', 'Invalid message or authorization');
  end if;

  select l.seller_id into v_seller_id
  from public.marketplace_sales_leads l
  join public.marketplace_sellers s on s.id = l.seller_id
  join public.users u on u.id = s.owner_user_id
  where l.id = p_lead_id and u.auth_user_id = auth.uid();

  if v_seller_id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'status', 404, 'error', 'Lead not found');
  end if;

  select * into v_session
  from private.sales_gateway_sessions
  where marketplace_lead_id = p_lead_id
    and status = 'active'
    and expires_at > pg_catalog.now()
  for update;

  if not found then
    return pg_catalog.jsonb_build_object('ok', false, 'status', 410, 'error', 'Customer channel session unavailable');
  end if;

  if exists (
    select 1 from private.sales_gateway_messages
    where session_id = v_session.id and idempotency_key = p_idempotency_key
  ) then
    return pg_catalog.jsonb_build_object('ok', true, 'duplicate', true);
  end if;

  select pg_catalog.count(*)::integer into v_count
  from private.sales_gateway_messages
  where session_id = v_session.id
    and actor = 'seller'
    and direction = 'outbound'
    and created_at > pg_catalog.now() - interval '5 minutes';

  if v_count >= 20 then
    return pg_catalog.jsonb_build_object('ok', false, 'status', 429, 'error', 'Seller reply rate limit reached');
  end if;

  insert into private.sales_gateway_messages(session_id, direction, actor, content, idempotency_key)
  values(v_session.id, 'outbound', 'seller', pg_catalog.btrim(p_message), p_idempotency_key)
  returning id into v_message_id;

  update public.marketplace_sales_tasks
  set status = 'in_progress', updated_at = pg_catalog.now()
  where lead_id = p_lead_id and seller_id = v_seller_id and status = 'planned';

  update private.sales_gateway_sessions
  set last_activity_at = pg_catalog.now(), updated_at = pg_catalog.now()
  where id = v_session.id;

  return pg_catalog.jsonb_build_object('ok', true, 'duplicate', false, 'message_id', v_message_id);
end;
$$;
