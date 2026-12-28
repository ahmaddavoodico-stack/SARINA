begin;

create or replace function public.create_export_specialist_invitation(
  p_case_id uuid,
  p_expert_profile_id uuid,
  p_share_fields text[]
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_user_id uuid;
  v_case record;
  v_language text;
  v_request_id uuid;
  v_fields text[];
  v_field text;
  v_snapshot jsonb := jsonb_build_object('export_case_id', p_case_id);
  v_scope jsonb;
begin
  v_user_id := public.current_sarina_user_id();
  if v_user_id is null then
    raise exception 'Authenticated SARINA user is required';
  end if;

  select c.id,c.farm_id,c.owner_user_id,c.product_name,c.variety,c.product_description,
         c.destination_markets,c.target_quantity,c.target_quantity_unit,
         c.harvest_window_start,c.harvest_window_end,c.quality_readiness_status,
         c.packaging_readiness_status,c.packaging_notes,c.certifications,c.cold_chain_required,
         c.responsibility_mode
    into v_case
    from public.sarina_export_cases c
   where c.id=p_case_id and c.owner_user_id=v_user_id;

  if not found then
    raise exception 'Export case not found or not owned by current user';
  end if;

  if v_case.responsibility_mode not in ('specialist_support','shared') then
    raise exception 'Choose specialist support or shared responsibility before inviting a specialist';
  end if;

  if p_share_fields is null or cardinality(p_share_fields)=0 then
    raise exception 'Select at least one product field to share';
  end if;

  if exists (
    select 1 from unnest(p_share_fields) as requested(field_name)
    where requested.field_name not in (
      'product_name','variety','product_description','destination_markets',
      'target_quantity','target_quantity_unit','harvest_window_start','harvest_window_end',
      'quality_readiness_status','packaging_readiness_status','packaging_notes',
      'certifications','cold_chain_required'
    )
  ) then
    raise exception 'The requested sharing scope contains a private or unsupported field';
  end if;

  v_fields := array(select distinct field_name from unnest(p_share_fields) as requested(field_name) order by field_name);
  if not ('product_name'=any(v_fields)) then
    raise exception 'Product name must be included in the specialist case brief';
  end if;

  if not exists (
    select 1
      from public.expert_profiles ep
      join public.expert_specialties es on es.expert_profile_id=ep.id
      join public.expertise_categories ec on ec.id=es.expertise_category_id
     where ep.id=p_expert_profile_id
       and ep.verification_status='verified'
       and ep.profile_visibility in ('directory','public')
       and ec.category_code in (
         'export_product_advocacy','export_quality_standards',
         'export_documents_compliance','export_institutional_followup'
       )
  ) then
    raise exception 'Selected profile is not a verified export product advocate';
  end if;

  foreach v_field in array v_fields loop
    case v_field
      when 'product_name' then v_snapshot := v_snapshot || jsonb_build_object('product_name',v_case.product_name);
      when 'variety' then v_snapshot := v_snapshot || jsonb_build_object('variety',v_case.variety);
      when 'product_description' then v_snapshot := v_snapshot || jsonb_build_object('product_description',v_case.product_description);
      when 'destination_markets' then v_snapshot := v_snapshot || jsonb_build_object('destination_markets',v_case.destination_markets);
      when 'target_quantity' then v_snapshot := v_snapshot || jsonb_build_object('target_quantity',v_case.target_quantity);
      when 'target_quantity_unit' then v_snapshot := v_snapshot || jsonb_build_object('target_quantity_unit',v_case.target_quantity_unit);
      when 'harvest_window_start' then v_snapshot := v_snapshot || jsonb_build_object('harvest_window_start',v_case.harvest_window_start);
      when 'harvest_window_end' then v_snapshot := v_snapshot || jsonb_build_object('harvest_window_end',v_case.harvest_window_end);
      when 'quality_readiness_status' then v_snapshot := v_snapshot || jsonb_build_object('quality_readiness_status',v_case.quality_readiness_status);
      when 'packaging_readiness_status' then v_snapshot := v_snapshot || jsonb_build_object('packaging_readiness_status',v_case.packaging_readiness_status);
      when 'packaging_notes' then v_snapshot := v_snapshot || jsonb_build_object('packaging_notes',v_case.packaging_notes);
      when 'certifications' then v_snapshot := v_snapshot || jsonb_build_object('certifications',v_case.certifications);
      when 'cold_chain_required' then v_snapshot := v_snapshot || jsonb_build_object('cold_chain_required',v_case.cold_chain_required);
    end case;
  end loop;

  v_scope := jsonb_build_object(
    'purpose','export_product_advocacy_support',
    'shared_fields',to_jsonb(v_fields),
    'excluded_fields',jsonb_build_array('farmer_notes','internal_entries','private_documents','buyer_negotiations'),
    'consent_version','export-specialist-share-v1'
  );

  select u.preferred_language into v_language
    from public.users u where u.id=v_user_id;

  insert into public.expert_requests(
    requester_user_id,farm_id,assigned_expert_profile_id,subject,problem_description,
    request_type,priority,status,preferred_language,requested_mode,consent_at,
    consent_scope,consented_context_snapshot,referral_source,referral_context
  ) values (
    v_user_id,v_case.farm_id,p_expert_profile_id,
    left('همراهی تخصصی صادرات محصول · '||v_case.product_name,180),
    'درخواست کشاورز برای همراهی به‌عنوان حامی تخصصی محصول در آماده‌سازی صادرات. محدوده مورد انتظار: بررسی کیفیت و ظرفیت محصول، استانداردها و مدارک، بسته‌بندی و پیگیری نهادی در حدود صلاحیت حرفه‌ای. این مأموریت به‌تنهایی اختیار حقوقی، گمرکی یا نمایندگی رسمی ایجاد نمی‌کند.',
    'business','normal','submitted',coalesce(v_language,'fa'),'in_app_message',now(),
    v_scope,v_snapshot,'farmer_selected',
    jsonb_build_object('source','export_case','export_case_id',p_case_id,'role','export_product_advocate')
  ) returning id into v_request_id;

  insert into public.expert_request_assignments(request_id,expert_profile_id,assignment_status)
  values (v_request_id,p_expert_profile_id,'offered');

  return v_request_id;
end;
$function$;

revoke all on function public.create_export_specialist_invitation(uuid,uuid,text[]) from public, anon, authenticated;
grant execute on function public.create_export_specialist_invitation(uuid,uuid,text[]) to authenticated;

comment on function public.create_export_specialist_invitation(uuid,uuid,text[]) is
  'Creates an atomic specialist invitation from a farmer-owned export case. Runs as invoker under RLS, restricts experts to verified export-product-advocacy specialties, and snapshots only the farmer-selected shareable fields.';

commit;