-- Secure central-admin workflow for conversational dossier knowledge.
create table if not exists public.sarina_dossier_knowledge_admin_audit (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references public.users(id) on delete set null,
  knowledge_id uuid references public.sarina_dossier_knowledge(id) on delete set null,
  action text not null check (action in ('created_draft','updated_draft','published','retired')),
  before_state jsonb not null default '{}'::jsonb,
  after_state jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists sarina_dossier_knowledge_admin_audit_created_idx
  on public.sarina_dossier_knowledge_admin_audit(created_at desc);
alter table public.sarina_dossier_knowledge_admin_audit enable row level security;
revoke all on public.sarina_dossier_knowledge_admin_audit from anon, authenticated;
grant select on public.sarina_dossier_knowledge_admin_audit to service_role;

create or replace function public.admin_list_sarina_dossier_knowledge()
returns table (
  id uuid, slug text, category text, language_code text, title text, content text,
  trigger_terms text[], target_fields text[], confidence_policy jsonb,
  scenario_examples jsonb, source_note text, priority integer, evidence_class text,
  status text, version integer, approved_at timestamptz, updated_at timestamptz
)
language plpgsql security definer
set search_path = pg_catalog, public, private
as $function$
begin
  if auth.uid() is null or not private.is_sarina_admin() then
    raise exception 'Central administrator access required' using errcode = '42501';
  end if;
  return query
  select k.id,k.slug,k.category,k.language_code,k.title,k.content,k.trigger_terms,
    k.target_fields,k.confidence_policy,k.scenario_examples,k.source_note,k.priority,
    k.evidence_class,k.status,k.version,k.approved_at,k.updated_at
  from public.sarina_dossier_knowledge k
  order by case k.status when 'draft' then 0 when 'published' then 1 else 2 end,
    k.priority desc,k.updated_at desc;
end;
$function$;

create or replace function public.admin_save_sarina_dossier_knowledge(
  p_entry jsonb,
  p_id uuid default null
)
returns uuid
language plpgsql security definer
set search_path = pg_catalog, public, private
as $function$
declare
  v_actor uuid;
  v_id uuid;
  v_slug text;
  v_category text;
  v_language text;
  v_title text;
  v_content text;
  v_trigger_terms text[];
  v_target_fields text[];
  v_confidence jsonb;
  v_examples jsonb;
  v_source_note text;
  v_priority integer;
  v_evidence text;
  v_before jsonb := '{}'::jsonb;
  v_action text;
begin
  if auth.uid() is null or not private.is_sarina_admin() then
    raise exception 'Central administrator access required' using errcode = '42501';
  end if;
  select u.id into v_actor from public.users u where u.auth_user_id = auth.uid() limit 1;
  if v_actor is null then raise exception 'Administrator profile not found' using errcode = 'P0002'; end if;

  v_slug := lower(btrim(coalesce(p_entry->>'slug','')));
  v_category := coalesce(p_entry->>'category','');
  v_language := coalesce(p_entry->>'language_code','fa');
  v_title := btrim(coalesce(p_entry->>'title',''));
  v_content := btrim(coalesce(p_entry->>'content',''));
  v_source_note := nullif(btrim(coalesce(p_entry->>'source_note','')),'');
  v_evidence := coalesce(nullif(p_entry->>'evidence_class',''),'operational_rule');
  v_priority := coalesce((p_entry->>'priority')::integer,50);
  v_confidence := coalesce(p_entry->'confidence_policy','{}'::jsonb);
  v_examples := coalesce(p_entry->'scenario_examples','[]'::jsonb);

  if v_slug !~ '^[a-z0-9_]{3,100}$' then raise exception 'Slug must use lowercase English letters, numbers and underscores.' using errcode='22023'; end if;
  if v_category not in ('core','field_logic','conversation','evidence','map','journey','terminology') then raise exception 'Unsupported knowledge category.' using errcode='22023'; end if;
  if v_language not in ('fa','en','ar') then raise exception 'Unsupported knowledge language.' using errcode='22023'; end if;
  if v_title = '' or v_content = '' then raise exception 'Title and content are required.' using errcode='22023'; end if;
  if v_priority < 1 or v_priority > 100 then raise exception 'Priority must be between 1 and 100.' using errcode='22023'; end if;
  if jsonb_typeof(v_confidence) <> 'object' or jsonb_typeof(v_examples) <> 'array' then raise exception 'Confidence policy must be an object and scenarios must be an array.' using errcode='22023'; end if;
  if jsonb_array_length(v_examples) > 30 then raise exception 'A knowledge entry may contain at most 30 scenarios.' using errcode='22023'; end if;
  if jsonb_typeof(coalesce(p_entry->'trigger_terms','[]'::jsonb)) <> 'array'
    or jsonb_typeof(coalesce(p_entry->'target_fields','[]'::jsonb)) <> 'array' then
    raise exception 'Trigger terms and target fields must be arrays.' using errcode='22023';
  end if;
  select coalesce(array_agg(value),array[]::text[]) into v_trigger_terms from jsonb_array_elements_text(coalesce(p_entry->'trigger_terms','[]'::jsonb));
  select coalesce(array_agg(value),array[]::text[]) into v_target_fields from jsonb_array_elements_text(coalesce(p_entry->'target_fields','[]'::jsonb));

  if p_id is null then
    insert into public.sarina_dossier_knowledge(slug,category,language_code,title,content,trigger_terms,target_fields,confidence_policy,scenario_examples,source_note,priority,evidence_class,status)
    values(v_slug,v_category,v_language,v_title,v_content,v_trigger_terms,v_target_fields,v_confidence,v_examples,v_source_note,v_priority,v_evidence,'draft')
    returning id into v_id;
    v_action := 'created_draft';
  else
    select to_jsonb(k) into v_before from public.sarina_dossier_knowledge k where k.id=p_id;
    if v_before is null then raise exception 'Knowledge entry not found.' using errcode='P0002'; end if;
    update public.sarina_dossier_knowledge set
      slug=v_slug,category=v_category,language_code=v_language,title=v_title,content=v_content,
      trigger_terms=v_trigger_terms,target_fields=v_target_fields,confidence_policy=v_confidence,
      scenario_examples=v_examples,source_note=v_source_note,priority=v_priority,evidence_class=v_evidence,
      status='draft',approved_by=null,approved_at=null
    where id=p_id returning id into v_id;
    v_action := 'updated_draft';
  end if;

  insert into public.sarina_dossier_knowledge_admin_audit(actor_user_id,knowledge_id,action,before_state,after_state)
  values(v_actor,v_id,v_action,v_before,(select to_jsonb(k) from public.sarina_dossier_knowledge k where k.id=v_id));
  return v_id;
end;
$function$;

create or replace function public.admin_publish_sarina_dossier_knowledge(p_id uuid)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public, private
as $function$
declare v_actor uuid; v_before jsonb; v_after jsonb;
begin
  if auth.uid() is null or not private.is_sarina_admin() then
    raise exception 'Central administrator access required' using errcode='42501';
  end if;
  select u.id into v_actor from public.users u where u.auth_user_id=auth.uid() limit 1;
  if v_actor is null then raise exception 'Administrator profile not found' using errcode='P0002'; end if;
  select to_jsonb(k) into v_before from public.sarina_dossier_knowledge k where k.id=p_id for update;
  if v_before is null then raise exception 'Knowledge entry not found.' using errcode='P0002'; end if;
  update public.sarina_dossier_knowledge set status='published',approved_by=v_actor,approved_at=now()
    where id=p_id and status='draft';
  if not found then raise exception 'Only draft entries can be approved.' using errcode='22023'; end if;
  select to_jsonb(k) into v_after from public.sarina_dossier_knowledge k where k.id=p_id;
  insert into public.sarina_dossier_knowledge_admin_audit(actor_user_id,knowledge_id,action,before_state,after_state)
  values(v_actor,p_id,'published',v_before,v_after);
  return jsonb_build_object('success',true,'id',p_id,'status','published');
end;
$function$;

create or replace function public.admin_retire_sarina_dossier_knowledge(p_id uuid)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public, private
as $function$
declare v_actor uuid; v_before jsonb; v_after jsonb;
begin
  if auth.uid() is null or not private.is_sarina_admin() then
    raise exception 'Central administrator access required' using errcode='42501';
  end if;
  select u.id into v_actor from public.users u where u.auth_user_id=auth.uid() limit 1;
  if v_actor is null then raise exception 'Administrator profile not found' using errcode='P0002'; end if;
  select to_jsonb(k) into v_before from public.sarina_dossier_knowledge k where k.id=p_id for update;
  if v_before is null then raise exception 'Knowledge entry not found.' using errcode='P0002'; end if;
  update public.sarina_dossier_knowledge set status='retired' where id=p_id and status='published';
  if not found then raise exception 'Only published entries can be retired.' using errcode='22023'; end if;
  select to_jsonb(k) into v_after from public.sarina_dossier_knowledge k where k.id=p_id;
  insert into public.sarina_dossier_knowledge_admin_audit(actor_user_id,knowledge_id,action,before_state,after_state)
  values(v_actor,p_id,'retired',v_before,v_after);
  return jsonb_build_object('success',true,'id',p_id,'status','retired');
end;
$function$;

revoke all on function public.admin_list_sarina_dossier_knowledge() from public,anon;
revoke all on function public.admin_save_sarina_dossier_knowledge(jsonb,uuid) from public,anon;
revoke all on function public.admin_publish_sarina_dossier_knowledge(uuid) from public,anon;
revoke all on function public.admin_retire_sarina_dossier_knowledge(uuid) from public,anon;
grant execute on function public.admin_list_sarina_dossier_knowledge() to authenticated;
grant execute on function public.admin_save_sarina_dossier_knowledge(jsonb,uuid) to authenticated;
grant execute on function public.admin_publish_sarina_dossier_knowledge(uuid) to authenticated;
grant execute on function public.admin_retire_sarina_dossier_knowledge(uuid) to authenticated;
