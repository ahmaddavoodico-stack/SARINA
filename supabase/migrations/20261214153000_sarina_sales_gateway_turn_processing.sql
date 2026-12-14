create or replace function public.sarina_sales_gateway_load_context(
  p_token_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session private.sales_gateway_sessions%rowtype;
  v_messages jsonb;
begin
  select * into v_session
  from private.sales_gateway_sessions
  where session_token_hash = p_token_hash
  for update;

  if not found or v_session.status <> 'active' or v_session.expires_at <= pg_catalog.now() then
    return pg_catalog.jsonb_build_object('ok', false, 'status', 401);
  end if;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'direction', m.direction, 'actor', m.actor,
        'content', m.content, 'created_at', m.created_at
      ) order by m.created_at desc
    ), '[]'::jsonb
  ) into v_messages
  from (
    select direction, actor, content, created_at
    from private.sales_gateway_messages
    where session_id = v_session.id
    order by created_at desc
    limit 12
  ) m;

  update private.sales_gateway_sessions
  set last_activity_at = pg_catalog.now(), updated_at = pg_catalog.now()
  where id = v_session.id;

  return pg_catalog.jsonb_build_object(
    'ok', true, 'session_id', v_session.id, 'channel', v_session.channel,
    'conversation_state', v_session.conversation_state, 'profile', v_session.profile,
    'attribution', v_session.attribution,
    'follow_up_consent', v_session.follow_up_consent_at is not null,
    'messages', v_messages
  );
end;
$$;

create or replace function public.sarina_sales_gateway_save_turn(
  p_token_hash text, p_profile jsonb, p_conversation_state text, p_reply text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session private.sales_gateway_sessions%rowtype;
  v_message_id uuid;
begin
  if pg_catalog.jsonb_typeof(p_profile) <> 'object'
     or p_conversation_state not in (
       'welcome','discovery','qualification','matching','recommendation',
       'quote_request','human_handoff','follow_up','closed'
     )
     or p_reply is null or pg_catalog.length(p_reply) < 1 or pg_catalog.length(p_reply) > 4000 then
    return pg_catalog.jsonb_build_object('ok', false, 'status', 400);
  end if;

  select * into v_session
  from private.sales_gateway_sessions
  where session_token_hash = p_token_hash
  for update;

  if not found or v_session.status <> 'active' or v_session.expires_at <= pg_catalog.now() then
    return pg_catalog.jsonb_build_object('ok', false, 'status', 401);
  end if;

  update private.sales_gateway_sessions
  set profile = p_profile, conversation_state = p_conversation_state,
      last_activity_at = pg_catalog.now(), updated_at = pg_catalog.now()
  where id = v_session.id;

  insert into private.sales_gateway_messages(session_id, direction, actor, content)
  values(v_session.id, 'outbound', 'assistant', p_reply)
  returning id into v_message_id;

  return pg_catalog.jsonb_build_object('ok', true, 'message_id', v_message_id);
end;
$$;

revoke all on function public.sarina_sales_gateway_load_context(text) from public, anon, authenticated;
revoke all on function public.sarina_sales_gateway_save_turn(text, jsonb, text, text) from public, anon, authenticated;
grant execute on function public.sarina_sales_gateway_load_context(text) to service_role;
grant execute on function public.sarina_sales_gateway_save_turn(text, jsonb, text, text) to service_role;
