-- Keep seller handoffs open until the seller actually replies.
alter table private.sales_gateway_missions
  add column if not exists seller_reply_message_id uuid null
  references private.sales_gateway_messages(id) on delete set null;

create or replace function private.capture_sales_gateway_mission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.direction = 'outbound' and new.actor = 'seller' then
    update private.sales_gateway_missions
    set status = 'completed',
        current_step = 'seller_replied',
        seller_reply_message_id = new.id,
        completed_at = now(),
        updated_at = now()
    where id = (
      select m.id
      from private.sales_gateway_missions m
      where m.session_id = new.session_id
        and m.status = 'waiting_for_seller'
      order by m.created_at desc
      limit 1
    );
    return new;
  end if;

  if new.direction <> 'inbound' then
    return new;
  end if;

  insert into private.sales_gateway_missions (
    session_id, inbound_message_id, source_channel, domain
  )
  select
    s.id,
    new.id,
    s.channel,
    case when s.channel = 'bale' then 'bale_marketplace' else 'storefront_buyer' end
  from private.sales_gateway_sessions s
  where s.id = new.session_id
    and s.channel in ('web', 'bale')
  on conflict (inbound_message_id) do nothing;

  return new;
end;
$function$;

create or replace function public.sarina_sales_gateway_finish_mission(
  p_token_hash text,
  p_inbound_message_id uuid,
  p_result_message_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_session private.sales_gateway_sessions%rowtype;
  v_mission_id uuid;
  v_waiting_for_seller boolean;
begin
  select * into v_session
  from private.sales_gateway_sessions
  where session_token_hash = p_token_hash
  for update;

  if not found or v_session.status <> 'active' or v_session.expires_at <= now() then
    return jsonb_build_object('ok', false, 'status', 401);
  end if;

  if not exists (
    select 1 from private.sales_gateway_messages m
    where m.id = p_result_message_id
      and m.session_id = v_session.id
      and m.direction = 'outbound'
      and m.actor = 'assistant'
  ) then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'INVALID_RESULT_MESSAGE');
  end if;

  v_waiting_for_seller := v_session.conversation_state = 'human_handoff';

  update private.sales_gateway_missions
  set status = case when v_waiting_for_seller then 'waiting_for_seller' else 'completed' end,
      current_step = case when v_waiting_for_seller then 'awaiting_seller' else 'answered' end,
      result_message_id = p_result_message_id,
      last_error_code = null,
      completed_at = case when v_waiting_for_seller then null else now() end,
      updated_at = now()
  where session_id = v_session.id
    and inbound_message_id = p_inbound_message_id
  returning id into v_mission_id;

  if not found then
    return jsonb_build_object('ok', false, 'status', 404, 'error', 'MISSION_NOT_FOUND');
  end if;

  return jsonb_build_object(
    'ok', true,
    'mission_id', v_mission_id,
    'status', case when v_waiting_for_seller then 'waiting_for_seller' else 'completed' end
  );
end;
$function$;

revoke all on function public.sarina_sales_gateway_finish_mission(text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.sarina_sales_gateway_finish_mission(text, uuid, uuid) to service_role;
