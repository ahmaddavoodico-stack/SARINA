-- Durable mission tracking for storefront and Bale inbound conversations.
-- This is intentionally separate from farm-bound sci_internal.sci_tasks.

create table if not exists private.sales_gateway_missions (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references private.sales_gateway_sessions(id) on delete cascade,
  inbound_message_id uuid not null unique references private.sales_gateway_messages(id) on delete cascade,
  source_channel text not null check (source_channel in ('web', 'bale')),
  domain text not null check (domain in ('storefront_buyer', 'bale_marketplace')),
  status text not null default 'queued'
    check (status in ('queued', 'running', 'waiting_for_seller', 'completed', 'failed')),
  current_step text not null default 'received',
  attempt_count integer not null default 0 check (attempt_count >= 0),
  result_message_id uuid null references private.sales_gateway_messages(id) on delete set null,
  last_error_code text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  started_at timestamptz null,
  completed_at timestamptz null
);

create index if not exists sales_gateway_missions_session_created_idx
  on private.sales_gateway_missions(session_id, created_at desc);
create index if not exists sales_gateway_missions_status_updated_idx
  on private.sales_gateway_missions(status, updated_at)
  where status in ('queued', 'running', 'failed');

alter table private.sales_gateway_missions enable row level security;
revoke all on table private.sales_gateway_missions from public, anon, authenticated;
grant select, insert, update on table private.sales_gateway_missions to service_role;

create or replace function private.capture_sales_gateway_mission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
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

revoke all on function private.capture_sales_gateway_mission() from public, anon, authenticated;

drop trigger if exists sales_gateway_capture_mission on private.sales_gateway_messages;
create trigger sales_gateway_capture_mission
after insert on private.sales_gateway_messages
for each row execute function private.capture_sales_gateway_mission();

create or replace function public.sarina_sales_gateway_start_mission(
  p_token_hash text,
  p_inbound_message_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_session private.sales_gateway_sessions%rowtype;
  v_mission private.sales_gateway_missions%rowtype;
begin
  select * into v_session
  from private.sales_gateway_sessions
  where session_token_hash = p_token_hash
  for update;

  if not found or v_session.status <> 'active' or v_session.expires_at <= now() then
    return jsonb_build_object('ok', false, 'status', 401);
  end if;

  update private.sales_gateway_missions m
  set status = case when m.status = 'queued' then 'running' else m.status end,
      current_step = case when m.status = 'queued' then 'generating_reply' else m.current_step end,
      attempt_count = case when m.status = 'queued' then m.attempt_count + 1 else m.attempt_count end,
      started_at = coalesce(m.started_at, now()),
      updated_at = now()
  where m.session_id = v_session.id
    and m.inbound_message_id = p_inbound_message_id
  returning * into v_mission;

  if not found then
    return jsonb_build_object('ok', false, 'status', 404, 'error', 'MISSION_NOT_FOUND');
  end if;

  return jsonb_build_object(
    'ok', true,
    'mission_id', v_mission.id,
    'status', v_mission.status,
    'attempt_count', v_mission.attempt_count
  );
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
  ) then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'INVALID_RESULT_MESSAGE');
  end if;

  update private.sales_gateway_missions
  set status = 'completed',
      current_step = 'answered',
      result_message_id = p_result_message_id,
      last_error_code = null,
      completed_at = now(),
      updated_at = now()
  where session_id = v_session.id
    and inbound_message_id = p_inbound_message_id
  returning id into v_mission_id;

  if not found then
    return jsonb_build_object('ok', false, 'status', 404, 'error', 'MISSION_NOT_FOUND');
  end if;

  return jsonb_build_object('ok', true, 'mission_id', v_mission_id, 'status', 'completed');
end;
$function$;

create or replace function public.sarina_sales_gateway_get_mission(
  p_token_hash text,
  p_inbound_message_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_session private.sales_gateway_sessions%rowtype;
  v_mission private.sales_gateway_missions%rowtype;
  v_reply text;
begin
  select * into v_session
  from private.sales_gateway_sessions
  where session_token_hash = p_token_hash
    and status = 'active'
    and expires_at > now();

  if not found then
    return jsonb_build_object('ok', false, 'status', 401);
  end if;

  select * into v_mission
  from private.sales_gateway_missions
  where session_id = v_session.id
    and inbound_message_id = p_inbound_message_id;

  if not found then
    return jsonb_build_object('ok', false, 'status', 404, 'error', 'MISSION_NOT_FOUND');
  end if;

  if v_mission.result_message_id is not null then
    select content into v_reply
    from private.sales_gateway_messages
    where id = v_mission.result_message_id
      and session_id = v_session.id
      and direction = 'outbound';
  end if;

  return jsonb_build_object(
    'ok', true,
    'mission_id', v_mission.id,
    'status', v_mission.status,
    'current_step', v_mission.current_step,
    'assistant_reply', v_reply
  );
end;
$function$;

revoke all on function public.sarina_sales_gateway_start_mission(text, uuid) from public, anon, authenticated;
revoke all on function public.sarina_sales_gateway_finish_mission(text, uuid, uuid) from public, anon, authenticated;
revoke all on function public.sarina_sales_gateway_get_mission(text, uuid) from public, anon, authenticated;
grant execute on function public.sarina_sales_gateway_start_mission(text, uuid) to service_role;
grant execute on function public.sarina_sales_gateway_finish_mission(text, uuid, uuid) to service_role;
grant execute on function public.sarina_sales_gateway_get_mission(text, uuid) to service_role;
