-- Run after applying sci_mission_cycle_manager_v1 and sci_mission_farmer_transition_guard.
-- Structural/security smoke test; creates no mission or farmer data.
do $$
begin
  if not exists (
    select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='sci_internal' and c.relname='sci_missions' and c.relrowsecurity
  ) then raise exception 'SCI mission table missing RLS'; end if;
  if not exists (
    select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='sci_internal' and c.relname='sci_mission_steps' and c.relrowsecurity
  ) then raise exception 'SCI mission steps table missing RLS'; end if;
  if not exists (
    select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='sci_internal' and c.relname='sci_mission_events' and c.relrowsecurity
  ) then raise exception 'SCI mission events table missing RLS'; end if;

  if has_table_privilege('anon','sci_internal.sci_missions','SELECT')
     or has_table_privilege('authenticated','sci_internal.sci_missions','SELECT')
     or has_table_privilege('anon','sci_internal.sci_mission_steps','SELECT')
     or has_table_privilege('authenticated','sci_internal.sci_mission_steps','SELECT')
     or has_table_privilege('anon','sci_internal.sci_mission_events','SELECT')
     or has_table_privilege('authenticated','sci_internal.sci_mission_events','SELECT') then
    raise exception 'Direct client access to private mission tables unexpectedly granted';
  end if;

  if has_function_privilege('anon','public.sci_create_mission(jsonb,jsonb,jsonb)','EXECUTE')
     or has_function_privilege('authenticated','public.sci_create_mission(jsonb,jsonb,jsonb)','EXECUTE')
     or has_function_privilege('anon','public.sci_get_mission_tree(uuid,uuid)','EXECUTE')
     or has_function_privilege('authenticated','public.sci_get_mission_tree(uuid,uuid)','EXECUTE')
     or has_function_privilege('anon','public.sci_transition_mission_step(uuid,text,text,uuid,text,text,text,jsonb)','EXECUTE')
     or has_function_privilege('authenticated','public.sci_transition_mission_step(uuid,text,text,uuid,text,text,text,jsonb)','EXECUTE')
     or has_function_privilege('anon','public.sci_control_mission(uuid,uuid,text,text)','EXECUTE')
     or has_function_privilege('authenticated','public.sci_control_mission(uuid,uuid,text,text)','EXECUTE') then
    raise exception 'Client execution of private mission RPC unexpectedly granted';
  end if;

  if not has_function_privilege('service_role','public.sci_create_mission(jsonb,jsonb,jsonb)','EXECUTE')
     or not has_function_privilege('service_role','public.sci_get_mission_tree(uuid,uuid)','EXECUTE')
     or not has_function_privilege('service_role','public.sci_transition_mission_step(uuid,text,text,uuid,text,text,text,jsonb)','EXECUTE')
     or not has_function_privilege('service_role','public.sci_control_mission(uuid,uuid,text,text)','EXECUTE') then
    raise exception 'service_role lacks a mission lifecycle RPC privilege';
  end if;

  if has_table_privilege('service_role','sci_internal.sci_mission_events','UPDATE')
     or has_table_privilege('service_role','sci_internal.sci_mission_events','DELETE') then
    raise exception 'Mission event history is not append-only';
  end if;

  if to_regprocedure('public.sci_create_mission(jsonb,jsonb,jsonb)') is null
     or to_regprocedure('public.sci_get_mission_tree(uuid,uuid)') is null
     or to_regprocedure('public.sci_transition_mission_step(uuid,text,text,uuid,text,text,text,jsonb)') is null
     or to_regprocedure('public.sci_control_mission(uuid,uuid,text,text)') is null then
    raise exception 'One or more mission lifecycle RPCs are missing';
  end if;
end;
$$;
