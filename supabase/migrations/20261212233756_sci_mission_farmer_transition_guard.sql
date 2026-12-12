-- Tighten the farmer-facing transition boundary.
-- Users can acknowledge their own waiting/approval stage and report execution;
-- only SCI/workers may assert external/specialist progress or verified completion.
create or replace function public.sci_transition_mission_step(
 p_mission_id uuid,p_step_key text,p_to_status text,p_owner_auth_user_id uuid,
 p_actor_kind text,p_actor_id text,p_reason_code text,p_result jsonb default '{}'::jsonb
) returns jsonb language plpgsql security invoker set search_path = ''
as $function$
declare
  v_mission sci_internal.sci_missions%rowtype;
  v_step sci_internal.sci_mission_steps%rowtype;
  v_from text;
  v_next_mission_status text;
  v_current text;
  v_released integer := 0;
  v_approval_ref uuid;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception 'Service role required' using errcode='42501';
  end if;
  if p_actor_kind not in ('user','sci','worker','system')
     or p_to_status not in ('ready','in_progress','waiting_for_farmer','waiting_for_specialist','waiting_for_external','completed','skipped','failed')
     or jsonb_typeof(coalesce(p_result,'{}'::jsonb)) <> 'object' then
    raise exception 'Invalid mission transition' using errcode='22023';
  end if;
  select * into v_mission from sci_internal.sci_missions
   where mission_id=p_mission_id and owner_auth_user_id=p_owner_auth_user_id for update;
  if not found then raise exception 'Mission not found' using errcode='P0002'; end if;
  if v_mission.status in ('paused','completed','cancelled','failed') then
    raise exception 'Mission is not transitionable' using errcode='42501';
  end if;
  select * into v_step from sci_internal.sci_mission_steps
   where mission_id=p_mission_id and step_key=p_step_key for update;
  if not found then raise exception 'Mission step not found' using errcode='P0002'; end if;
  v_from := v_step.status;

  if not (
    (p_to_status='in_progress' and v_from='ready')
    or (p_to_status in ('waiting_for_farmer','waiting_for_specialist','waiting_for_external') and v_from in ('ready','in_progress'))
    or (p_to_status='completed' and v_from in ('in_progress','waiting_for_farmer'))
    or (p_to_status='skipped' and v_from='ready')
    or (p_to_status='failed' and v_from in ('in_progress','waiting_for_farmer','waiting_for_specialist','waiting_for_external'))
    or (p_to_status='ready' and v_from in ('waiting_for_farmer','waiting_for_specialist','waiting_for_external','failed'))
  ) then raise exception 'Invalid step status transition' using errcode='22023'; end if;
  if v_from='blocked' then raise exception 'Step dependencies are not complete' using errcode='42501'; end if;
  if p_to_status='ready' and exists(
    select 1 from unnest(v_step.depends_on) d
    where not exists(select 1 from sci_internal.sci_mission_steps s
      where s.mission_id=p_mission_id and s.step_key=d and s.status in ('completed','skipped'))
  ) then raise exception 'Step dependencies are not complete' using errcode='42501'; end if;

  if p_actor_kind='user' then
    if not (
      (p_to_status='in_progress' and v_from='ready'
        and (not v_step.requires_farmer_approval or v_step.approval_ref is not null))
      or (p_to_status='ready' and v_from='waiting_for_farmer'
        and (not v_step.requires_farmer_approval or p_result->>'decision'='approved'))
      or (p_to_status='completed' and v_from='waiting_for_farmer'
        and v_step.step_type='approval' and p_result->>'decision'='approved')
      or (p_to_status='completed' and v_from='in_progress'
        and v_step.step_type='execution' and p_result->>'completion_source'='farmer_report')
    ) then raise exception 'Farmer cannot assert this mission transition' using errcode='42501'; end if;
  end if;

  if p_actor_kind in ('sci','worker','system') and p_to_status='in_progress'
     and v_step.requires_farmer_approval and v_step.approval_ref is null then
    raise exception 'Farmer approval is required before this step can start' using errcode='42501';
  end if;

  if p_actor_kind='user' and p_to_status in ('ready','completed')
     and v_from='waiting_for_farmer' and v_step.requires_farmer_approval then
    v_approval_ref := gen_random_uuid();
  else
    v_approval_ref := v_step.approval_ref;
  end if;

  update sci_internal.sci_mission_steps set status=p_to_status,approval_ref=v_approval_ref,
    result=case when p_result='{}'::jsonb then result else p_result end,
    failure_code=case when p_to_status='failed' then left(coalesce(nullif(p_reason_code,''),'MISSION_STEP_FAILED'),120) else null end,
    completed_at=case when p_to_status in ('completed','skipped','failed') then now() else null end,
    updated_at=now() where step_id=v_step.step_id;

  insert into sci_internal.sci_mission_events(
    mission_id,step_id,event_type,from_status,to_status,actor_kind,actor_id,reason_code,metadata
  ) values (
    p_mission_id,v_step.step_id,'mission_step_transition',v_from,p_to_status,p_actor_kind,
    left(coalesce(p_actor_id,''),160),left(coalesce(nullif(p_reason_code,''),'STATUS_CHANGED'),120),
    jsonb_build_object('step_key',p_step_key,'approval_recorded',v_approval_ref is distinct from v_step.approval_ref)
  );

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
   where mission_id=p_mission_id
     and status in ('in_progress','ready','waiting_for_farmer','waiting_for_specialist','waiting_for_external','failed')
   order by sequence_no limit 1;
  update sci_internal.sci_missions set status=v_next_mission_status,current_step_key=v_current,
    completed_at=case when v_next_mission_status='completed' then now() else null end,updated_at=now()
  where mission_id=p_mission_id;
  return jsonb_build_object('mission_id',p_mission_id,'mission_status',v_next_mission_status,
    'step_key',p_step_key,'step_status',p_to_status,'released_steps',v_released,'current_step_key',v_current,
    'approval_recorded',v_approval_ref is distinct from v_step.approval_ref);
end;
$function$;
