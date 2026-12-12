-- Mission Cycle Manager v1: workflow aggregate above the existing SCI durable task runtime.
-- A mission coordinates existing domain records and SCI tasks; it is not a second task queue.
create table if not exists sci_internal.sci_missions (
  mission_id uuid primary key,
  root_task_id uuid not null unique references sci_internal.sci_tasks(task_id) on delete restrict,
  owner_auth_user_id uuid not null references auth.users(id) on delete restrict,
  farm_id uuid not null references public.farms(id) on delete restrict,
  mission_type text not null check (mission_type in (
    'farm_onboarding','productivity_improvement','market_research',
    'specialist_support','crop_health','soil_water','irrigation','general'
  )),
  title text not null check (char_length(title) between 3 and 160),
  request_summary text not null default '' check (char_length(request_summary) <= 2000),
  channel text not null check (channel in ('chat','voice','api','internal')),
  status text not null default 'active' check (status in (
    'active','waiting_for_farmer','waiting_for_specialist','waiting_for_external',
    'paused','completed','cancelled','failed'
  )),
  status_before_pause text check (status_before_pause in (
    'active','waiting_for_farmer','waiting_for_specialist','waiting_for_external'
  )),
  current_step_key text,
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 200),
  request_fingerprint text not null,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  unique(owner_auth_user_id,idempotency_key),
  constraint sci_mission_pause_shape check (
    (status = 'paused' and status_before_pause is not null)
    or (status <> 'paused' and status_before_pause is null)
  )
);

create table if not exists sci_internal.sci_mission_steps (
  step_id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references sci_internal.sci_missions(mission_id) on delete restrict,
  step_key text not null check (step_key ~ '^[a-z][a-z0-9_]{1,59}$'),
  sequence_no integer not null check (sequence_no between 1 and 20),
  title text not null check (char_length(title) between 2 and 180),
  step_type text not null check (step_type in (
    'intake','context','analysis','conversation','specialist','market_research',
    'approval','execution','institutional','review','outcome'
  )),
  status text not null check (status in (
    'blocked','ready','in_progress','waiting_for_farmer','waiting_for_specialist',
    'waiting_for_external','completed','skipped','failed','cancelled'
  )),
  depends_on text[] not null default '{}',
  requires_farmer_approval boolean not null default false,
  approval_ref uuid,
  task_id uuid references sci_internal.sci_tasks(task_id) on delete set null,
  source_kind text check (source_kind is null or char_length(source_kind) <= 80),
  source_id text check (source_id is null or char_length(source_id) <= 160),
  input_refs jsonb not null default '[]'::jsonb check (jsonb_typeof(input_refs) = 'array'),
  result jsonb not null default '{}'::jsonb check (jsonb_typeof(result) = 'object'),
  failure_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  unique(mission_id,step_key),
  unique(mission_id,sequence_no)
);
create index if not exists sci_mission_steps_status_idx
  on sci_internal.sci_mission_steps(mission_id,status,sequence_no);

create table if not exists sci_internal.sci_mission_events (
  event_id bigint generated always as identity primary key,
  mission_id uuid not null references sci_internal.sci_missions(mission_id) on delete restrict,
  step_id uuid references sci_internal.sci_mission_steps(step_id) on delete restrict,
  event_type text not null,
  from_status text,
  to_status text not null,
  actor_kind text not null check (actor_kind in ('user','sci','worker','system')),
  actor_id text,
  reason_code text not null,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);
create index if not exists sci_mission_events_history_idx
  on sci_internal.sci_mission_events(mission_id,event_id);

alter table sci_internal.sci_missions enable row level security;
alter table sci_internal.sci_mission_steps enable row level security;
alter table sci_internal.sci_mission_events enable row level security;
revoke all on schema sci_internal from public,anon,authenticated;
grant usage on schema sci_internal to service_role;
revoke all on sci_internal.sci_missions,sci_internal.sci_mission_steps,sci_internal.sci_mission_events from public,anon,authenticated;
grant select,insert,update on sci_internal.sci_missions to service_role;
grant select,insert,update on sci_internal.sci_mission_steps to service_role;
grant select,insert on sci_internal.sci_mission_events to service_role;
grant usage,select on sequence sci_internal.sci_mission_events_event_id_seq to service_role;

comment on table sci_internal.sci_missions is
  'Mission-level workflow aggregate. Coordinates domain records and SCI tasks; it is not a parallel execution queue.';
comment on table sci_internal.sci_mission_steps is
  'Ordered/dependency-aware mission stages. Execution remains in existing domain records and SCI task runtime.';
comment on table sci_internal.sci_mission_events is
  'Append-only mission and stage lifecycle audit events.';

create or replace function public.sci_create_mission(p_mission jsonb,p_steps jsonb,p_task jsonb)
returns jsonb language plpgsql security invoker set search_path = ''
as $function$
declare
  v_mission_id uuid; v_owner_id uuid; v_farm_id uuid; v_type text; v_title text;
  v_summary text; v_channel text; v_idempotency text; v_fingerprint text;
  v_existing sci_internal.sci_missions%rowtype; v_task_result jsonb; v_step jsonb;
  v_key text; v_title_step text; v_type_step text; v_deps text[];
  v_seen text[] := '{}'; v_seq integer := 0; v_first_step text; v_initial_status text;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception 'Service role required' using errcode='42501';
  end if;
  if jsonb_typeof(p_mission) <> 'object' or jsonb_typeof(p_steps) <> 'array'
     or jsonb_array_length(p_steps) < 1 or jsonb_array_length(p_steps) > 20
     or jsonb_typeof(p_task) <> 'object' then
    raise exception 'Invalid mission envelope' using errcode='22023';
  end if;
  v_mission_id := (p_mission->>'mission_id')::uuid;
  v_owner_id := (p_mission->>'owner_auth_user_id')::uuid;
  v_farm_id := (p_mission->>'farm_id')::uuid;
  v_type := p_mission->>'mission_type';
  v_title := trim(p_mission->>'title');
  v_summary := coalesce(p_mission->>'request_summary','');
  v_channel := coalesce(p_mission->>'channel','chat');
  v_idempotency := p_mission->>'idempotency_key';
  if v_mission_id is null or v_owner_id is null or v_farm_id is null
     or v_type not in ('farm_onboarding','productivity_improvement','market_research','specialist_support','crop_health','soil_water','irrigation','general')
     or v_title is null or char_length(v_title) not between 3 and 160
     or char_length(v_summary) > 2000 or v_channel not in ('chat','voice','api','internal')
     or v_idempotency is null or char_length(v_idempotency) not between 8 and 200
     or (p_task->>'task_id')::uuid <> v_mission_id
     or (p_task->>'owner_auth_user_id')::uuid <> v_owner_id
     or (p_task->>'farm_id')::uuid <> v_farm_id then
    raise exception 'Mission/task scope or fields invalid' using errcode='22023';
  end if;
  v_fingerprint := md5(jsonb_build_object('mission_type',v_type,'title',v_title,
    'request_summary',v_summary,'channel',v_channel,'steps',p_steps)::text);
  select * into v_existing from sci_internal.sci_missions
   where owner_auth_user_id=v_owner_id and idempotency_key=v_idempotency;
  if found then
    if v_existing.request_fingerprint <> v_fingerprint then
      raise exception 'Idempotency key reused for a different mission' using errcode='22023';
    end if;
    return jsonb_build_object('mission_id',v_existing.mission_id,'root_task_id',v_existing.root_task_id,'status',v_existing.status,'duplicate',true);
  end if;

  for v_step in select value from jsonb_array_elements(p_steps) with ordinality as x(value,ord) order by ord loop
    v_seq := v_seq + 1;
    if jsonb_typeof(v_step) <> 'object' then raise exception 'Mission step must be an object' using errcode='22023'; end if;
    v_key := v_step->>'step_key'; v_title_step := trim(v_step->>'title'); v_type_step := v_step->>'step_type';
    if v_key is null or v_key !~ '^[a-z][a-z0-9_]{1,59}$'
       or v_title_step is null or char_length(v_title_step) not between 2 and 180
       or v_type_step not in ('intake','context','analysis','conversation','specialist','market_research','approval','execution','institutional','review','outcome')
       or jsonb_typeof(coalesce(v_step->'depends_on','[]'::jsonb)) <> 'array' then
      raise exception 'Invalid mission step fields' using errcode='22023';
    end if;
    if v_key = any(v_seen) then raise exception 'Duplicate mission step key' using errcode='22023'; end if;
    v_deps := array(select jsonb_array_elements_text(coalesce(v_step->'depends_on','[]'::jsonb)));
    if exists(select 1 from unnest(v_deps) d where not (d = any(v_seen))) then
      raise exception 'Mission step dependency must reference an earlier step' using errcode='22023';
    end if;
    if cardinality(v_deps) <> (select count(distinct d) from unnest(v_deps) d) then
      raise exception 'Duplicate mission step dependency' using errcode='22023';
    end if;
    if v_seq=1 and cardinality(v_deps)=0 then v_first_step := v_key; end if;
    v_seen := array_append(v_seen,v_key);
  end loop;

  v_task_result := public.sci_create_task(p_task);
  insert into sci_internal.sci_missions(
    mission_id,root_task_id,owner_auth_user_id,farm_id,mission_type,title,request_summary,
    channel,status,current_step_key,idempotency_key,request_fingerprint,metadata
  ) values (
    v_mission_id,(v_task_result->>'task_id')::uuid,v_owner_id,v_farm_id,v_type,v_title,v_summary,
    v_channel,'active',v_first_step,v_idempotency,v_fingerprint,coalesce(p_mission->'metadata','{}'::jsonb)
  );
  v_seq := 0;
  for v_step in select value from jsonb_array_elements(p_steps) with ordinality as x(value,ord) order by ord loop
    v_seq := v_seq + 1; v_key := v_step->>'step_key';
    v_deps := array(select jsonb_array_elements_text(coalesce(v_step->'depends_on','[]'::jsonb)));
    v_initial_status := case when cardinality(v_deps)=0 then 'ready' else 'blocked' end;
    insert into sci_internal.sci_mission_steps(
      mission_id,step_key,sequence_no,title,step_type,status,depends_on,requires_farmer_approval,input_refs
    ) values (
      v_mission_id,v_key,v_seq,v_step->>'title',v_step->>'step_type',v_initial_status,v_deps,
      coalesce((v_step->>'requires_farmer_approval')::boolean,false),coalesce(v_step->'input_refs','[]'::jsonb)
    );
  end loop;
  insert into sci_internal.sci_mission_events(mission_id,event_type,from_status,to_status,actor_kind,actor_id,reason_code,metadata)
  values(v_mission_id,'mission_created',null,'active','sci',v_owner_id::text,'MISSION_ACCEPTED',
    jsonb_build_object('mission_type',v_type,'step_count',v_seq,'root_task_id',v_task_result->>'task_id'));
  return jsonb_build_object('mission_id',v_mission_id,'root_task_id',v_task_result->>'task_id','status','active','duplicate',false);
end;
$function$;

create or replace function public.sci_get_mission_tree(p_mission_id uuid,p_owner_auth_user_id uuid)
returns jsonb language plpgsql security invoker set search_path = ''
as $function$
declare v_result jsonb;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then raise exception 'Service role required' using errcode='42501'; end if;
  select jsonb_build_object(
    'mission',to_jsonb(m),
    'steps',coalesce((select jsonb_agg(to_jsonb(s) order by s.sequence_no) from sci_internal.sci_mission_steps s where s.mission_id=m.mission_id),'[]'::jsonb),
    'events',coalesce((select jsonb_agg(to_jsonb(e) order by e.event_id) from sci_internal.sci_mission_events e where e.mission_id=m.mission_id),'[]'::jsonb),
    'root_task',(select to_jsonb(t)-'lease_token'-'queue_message_id'-'request_payload' from sci_internal.sci_tasks t where t.task_id=m.root_task_id)
  ) into v_result from sci_internal.sci_missions m
  where m.mission_id=p_mission_id and m.owner_auth_user_id=p_owner_auth_user_id;
  if v_result is null then raise exception 'Mission not found' using errcode='P0002'; end if;
  return v_result;
end;
$function$;

create or replace function public.sci_transition_mission_step(
 p_mission_id uuid,p_step_key text,p_to_status text,p_owner_auth_user_id uuid,
 p_actor_kind text,p_actor_id text,p_reason_code text,p_result jsonb default '{}'::jsonb
) returns jsonb language plpgsql security invoker set search_path = ''
as $function$
declare
  v_mission sci_internal.sci_missions%rowtype; v_step sci_internal.sci_mission_steps%rowtype;
  v_from text; v_next_mission_status text; v_current text; v_released integer := 0;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then raise exception 'Service role required' using errcode='42501'; end if;
  if p_actor_kind not in ('user','sci','worker','system')
     or p_to_status not in ('ready','in_progress','waiting_for_farmer','waiting_for_specialist','waiting_for_external','completed','skipped','failed')
     or jsonb_typeof(coalesce(p_result,'{}'::jsonb)) <> 'object' then
    raise exception 'Invalid mission transition' using errcode='22023';
  end if;
  select * into v_mission from sci_internal.sci_missions
   where mission_id=p_mission_id and owner_auth_user_id=p_owner_auth_user_id for update;
  if not found then raise exception 'Mission not found' using errcode='P0002'; end if;
  if v_mission.status in ('paused','completed','cancelled','failed') then raise exception 'Mission is not transitionable' using errcode='42501'; end if;
  select * into v_step from sci_internal.sci_mission_steps
   where mission_id=p_mission_id and step_key=p_step_key for update;
  if not found then raise exception 'Mission step not found' using errcode='P0002'; end if;
  v_from := v_step.status;
  if not (
    (p_to_status='in_progress' and v_from='ready')
    or (p_to_status in ('waiting_for_farmer','waiting_for_specialist','waiting_for_external') and v_from in ('ready','in_progress'))
    or (p_to_status='completed' and v_from in ('in_progress','waiting_for_farmer','waiting_for_specialist','waiting_for_external'))
    or (p_to_status='skipped' and v_from='ready')
    or (p_to_status='failed' and v_from in ('in_progress','waiting_for_farmer','waiting_for_specialist','waiting_for_external'))
    or (p_to_status='ready' and v_from in ('waiting_for_farmer','waiting_for_specialist','waiting_for_external','failed'))
  ) then raise exception 'Invalid step status transition' using errcode='22023'; end if;
  if v_from='blocked' then raise exception 'Step dependencies are not complete' using errcode='42501'; end if;
  if p_to_status='ready' and exists(
    select 1 from unnest(v_step.depends_on) d
    where not exists(select 1 from sci_internal.sci_mission_steps s where s.mission_id=p_mission_id and s.step_key=d and s.status in ('completed','skipped'))
  ) then raise exception 'Step dependencies are not complete' using errcode='42501'; end if;

  update sci_internal.sci_mission_steps set status=p_to_status,
    result=case when p_result='{}'::jsonb then result else p_result end,
    failure_code=case when p_to_status='failed' then left(coalesce(nullif(p_reason_code,''),'MISSION_STEP_FAILED'),120) else null end,
    completed_at=case when p_to_status in ('completed','skipped','failed') then now() else null end,
    updated_at=now() where step_id=v_step.step_id;

  insert into sci_internal.sci_mission_events(mission_id,step_id,event_type,from_status,to_status,actor_kind,actor_id,reason_code,metadata)
  values(p_mission_id,v_step.step_id,'mission_step_transition',v_from,p_to_status,p_actor_kind,
    left(coalesce(p_actor_id,''),160),left(coalesce(nullif(p_reason_code,''),'STATUS_CHANGED'),120),
    jsonb_build_object('step_key',p_step_key));

  update sci_internal.sci_mission_steps s set status='ready',updated_at=now()
  where s.mission_id=p_mission_id and s.status='blocked'
    and s.depends_on <@ coalesce((select array_agg(done.step_key) from sci_internal.sci_mission_steps done
      where done.mission_id=p_mission_id and done.status in ('completed','skipped')),'{}'::text[]);
  get diagnostics v_released = row_count;

  select case
    when bool_and(status in ('completed','skipped')) then 'completed'
    when bool_or(status='waiting_for_farmer') then 'waiting_for_farmer'
    when bool_or(status='waiting_for_specialist') then 'waiting_for_specialist'
    when bool_or(status='waiting_for_external') then 'waiting_for_external'
    else 'active'
  end into v_next_mission_status from sci_internal.sci_mission_steps where mission_id=p_mission_id;
  select step_key into v_current from sci_internal.sci_mission_steps
   where mission_id=p_mission_id and status in ('in_progress','ready','waiting_for_farmer','waiting_for_specialist','waiting_for_external')
   order by sequence_no limit 1;
  update sci_internal.sci_missions set status=v_next_mission_status,current_step_key=v_current,
    completed_at=case when v_next_mission_status='completed' then now() else null end,updated_at=now()
  where mission_id=p_mission_id;
  return jsonb_build_object('mission_id',p_mission_id,'mission_status',v_next_mission_status,
    'step_key',p_step_key,'step_status',p_to_status,'released_steps',v_released,'current_step_key',v_current);
end;
$function$;

create or replace function public.sci_control_mission(p_mission_id uuid,p_owner_auth_user_id uuid,p_action text,p_actor_id text)
returns jsonb language plpgsql security invoker set search_path = ''
as $function$
declare v_mission sci_internal.sci_missions%rowtype; v_next text; v_cancelled integer := 0;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then raise exception 'Service role required' using errcode='42501'; end if;
  if p_action not in ('pause','resume','cancel') then raise exception 'Unsupported mission action' using errcode='22023'; end if;
  select * into v_mission from sci_internal.sci_missions
   where mission_id=p_mission_id and owner_auth_user_id=p_owner_auth_user_id for update;
  if not found then raise exception 'Mission not found' using errcode='P0002'; end if;
  if p_action='pause' then
    if v_mission.status not in ('active','waiting_for_farmer','waiting_for_specialist','waiting_for_external') then
      raise exception 'Mission cannot be paused from current state' using errcode='22023';
    end if;
    update sci_internal.sci_missions set status_before_pause=v_mission.status,status='paused',updated_at=now() where mission_id=p_mission_id;
    v_next := 'paused';
  elsif p_action='resume' then
    if v_mission.status <> 'paused' or v_mission.status_before_pause is null then raise exception 'Mission is not paused' using errcode='22023'; end if;
    v_next := v_mission.status_before_pause;
    update sci_internal.sci_missions set status=v_next,status_before_pause=null,updated_at=now() where mission_id=p_mission_id;
  else
    if v_mission.status in ('completed','cancelled') then raise exception 'Mission is already terminal' using errcode='22023'; end if;
    perform public.sci_cancel_task(v_mission.root_task_id,p_owner_auth_user_id);
    update sci_internal.sci_mission_steps set status='cancelled',completed_at=now(),updated_at=now()
      where mission_id=p_mission_id and status not in ('completed','skipped','cancelled');
    update sci_internal.sci_missions set status='cancelled',status_before_pause=null,completed_at=now(),updated_at=now() where mission_id=p_mission_id;
    v_next := 'cancelled';
    select count(*) into v_cancelled from sci_internal.sci_mission_steps where mission_id=p_mission_id and status='cancelled';
  end if;
  insert into sci_internal.sci_mission_events(mission_id,event_type,from_status,to_status,actor_kind,actor_id,reason_code,metadata)
  values(p_mission_id,'mission_control',v_mission.status,v_next,'user',left(coalesce(p_actor_id,''),160),
    'OWNER_'||upper(p_action),jsonb_build_object('cancelled_steps',v_cancelled));
  return jsonb_build_object('mission_id',p_mission_id,'status',v_next,'cancelled_steps',v_cancelled);
end;
$function$;

revoke all on function public.sci_create_mission(jsonb,jsonb,jsonb) from public,anon,authenticated;
revoke all on function public.sci_get_mission_tree(uuid,uuid) from public,anon,authenticated;
revoke all on function public.sci_transition_mission_step(uuid,text,text,uuid,text,text,text,jsonb) from public,anon,authenticated;
revoke all on function public.sci_control_mission(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.sci_create_mission(jsonb,jsonb,jsonb) to service_role;
grant execute on function public.sci_get_mission_tree(uuid,uuid) to service_role;
grant execute on function public.sci_transition_mission_step(uuid,text,text,uuid,text,text,text,jsonb) to service_role;
grant execute on function public.sci_control_mission(uuid,uuid,text,text) to service_role;
