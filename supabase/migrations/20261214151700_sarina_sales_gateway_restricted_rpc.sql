create or replace function public.sarina_sales_gateway_create_session(
  p_channel text,
  p_token_hash text,
  p_consent_version text,
  p_follow_up_consent boolean,
  p_attribution jsonb
)
returns table(session_id uuid, expires_at timestamptz)
language sql
security definer
set search_path = ''
as $$
  insert into private.sales_gateway_sessions (
    channel, session_token_hash, data_processing_consent_at,
    follow_up_consent_at, consent_version, attribution, expires_at
  )
  values (
    p_channel,
    p_token_hash,
    pg_catalog.now(),
    case when p_follow_up_consent then pg_catalog.now() else null end,
    p_consent_version,
    coalesce(p_attribution, '{}'::jsonb),
    pg_catalog.now() + interval '30 days'
  )
  returning id, expires_at;
$$;

create or replace function public.sarina_sales_gateway_receive_message(
  p_token_hash text,
  p_content text,
  p_idempotency_key text,
  p_external_message_id text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session private.sales_gateway_sessions%rowtype;
  v_duplicate_id uuid;
  v_recent_count integer;
  v_message_id uuid;
begin
  select * into v_session
  from private.sales_gateway_sessions
  where session_token_hash = p_token_hash
  for update;

  if not found
     or v_session.status <> 'active'
     or v_session.expires_at <= pg_catalog.now() then
    return pg_catalog.jsonb_build_object(
      'ok', false, 'error', 'Session expired or unavailable', 'status', 401
    );
  end if;

  if p_external_message_id is not null and v_session.channel <> 'bale' then
    return pg_catalog.jsonb_build_object(
      'ok', false, 'error', 'External message IDs are reserved for provider adapters', 'status', 400
    );
  end if;

  select id into v_duplicate_id
  from private.sales_gateway_messages
  where session_id = v_session.id
    and (
      idempotency_key = p_idempotency_key
      or (p_external_message_id is not null and external_message_id = p_external_message_id)
    )
  limit 1;

  if found then
    return pg_catalog.jsonb_build_object(
      'ok', true,
      'duplicate', true,
      'message_id', v_duplicate_id,
      'conversation_state', v_session.conversation_state
    );
  end if;

  select pg_catalog.count(*)::integer into v_recent_count
  from private.sales_gateway_messages
  where session_id = v_session.id
    and direction = 'inbound'
    and created_at > pg_catalog.now() - interval '5 minutes';

  if v_recent_count >= 20 then
    return pg_catalog.jsonb_build_object(
      'ok', false, 'error', 'Message rate limit reached', 'status', 429
    );
  end if;

  insert into private.sales_gateway_messages (
    session_id, direction, actor, content, external_message_id, idempotency_key
  )
  values (
    v_session.id, 'inbound', 'customer', p_content, p_external_message_id, p_idempotency_key
  )
  returning id into v_message_id;

  update private.sales_gateway_sessions
  set last_activity_at = pg_catalog.now(), updated_at = pg_catalog.now()
  where id = v_session.id;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'duplicate', false,
    'message_id', v_message_id,
    'conversation_state', v_session.conversation_state
  );
end;
$$;

revoke all on function public.sarina_sales_gateway_create_session(text, text, text, boolean, jsonb)
  from public, anon, authenticated;
revoke all on function public.sarina_sales_gateway_receive_message(text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.sarina_sales_gateway_create_session(text, text, text, boolean, jsonb)
  to service_role;
grant execute on function public.sarina_sales_gateway_receive_message(text, text, text, text)
  to service_role;
