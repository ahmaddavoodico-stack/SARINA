create unique index if not exists service_contracts_one_open_per_request_idx
  on public.service_contracts (source_request_id)
  where source_request_id is not null
    and status in ('draft','proposed','accepted','active');

create or replace function public.create_expert_partnership_offer(
  p_request_id uuid,
  p_offer jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_actor uuid;
  v_request public.expert_requests%rowtype;
  v_expert_profile_id uuid;
  v_contract_id uuid;
  v_title text;
  v_description text;
  v_pricing_model text;
  v_currency text;
  v_amount numeric;
  v_start_at timestamptz;
  v_end_at timestamptz;
  v_goal text;
  v_expert_responsibilities text;
  v_farmer_responsibilities text;
  v_schedule text;
  v_payment_terms text;
  v_results text;
  v_limitations text;
  v_terms jsonb;
begin
  if auth.uid() is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;
  if p_offer is null or jsonb_typeof(p_offer) <> 'object' then
    raise exception 'invalid_offer' using errcode = '22023';
  end if;

  select u.id into v_actor
  from public.users u
  where u.auth_user_id = auth.uid()
  limit 1;
  if v_actor is null then
    raise exception 'sarina_profile_not_found' using errcode = '42501';
  end if;

  select * into v_request
  from public.expert_requests
  where id = p_request_id
  for update;
  if not found then
    raise exception 'request_not_found' using errcode = 'P0002';
  end if;

  select ep.id into v_expert_profile_id
  from public.expert_profiles ep
  join public.expert_request_assignments a
    on a.expert_profile_id = ep.id
   and a.request_id = v_request.id
   and a.assignment_status = 'accepted'
  where ep.user_id = v_actor
    and ep.verification_status = 'verified'
    and ep.id = v_request.assigned_expert_profile_id
  limit 1;
  if v_expert_profile_id is null then
    raise exception 'verified_assigned_expert_required' using errcode = '42501';
  end if;

  if v_request.status not in ('assigned','in_progress','waiting_user') then
    raise exception 'request_not_eligible_for_offer' using errcode = '55000';
  end if;
  if v_request.farm_id is null then
    raise exception 'request_farm_required' using errcode = '23514';
  end if;

  if exists (
    select 1 from public.service_contracts c
    where c.source_request_id = p_request_id
      and c.status in ('draft','proposed','accepted','active')
  ) then
    raise exception 'open_offer_already_exists' using errcode = '23505';
  end if;

  v_title := nullif(btrim(p_offer->>'title'),'');
  v_description := coalesce(nullif(btrim(p_offer->>'description'),''),'');
  v_pricing_model := coalesce(nullif(p_offer->>'pricing_model',''),'fixed_fee');
  v_currency := upper(coalesce(nullif(btrim(p_offer->>'currency_code'),''),'IRR'));
  v_amount := nullif(p_offer->>'base_amount','')::numeric;
  v_start_at := nullif(p_offer->>'start_at','')::timestamptz;
  v_end_at := nullif(p_offer->>'end_at','')::timestamptz;
  v_goal := nullif(btrim(p_offer->>'shared_goal'),'');
  v_expert_responsibilities := nullif(btrim(p_offer->>'expert_responsibilities'),'');
  v_farmer_responsibilities := nullif(btrim(p_offer->>'farmer_responsibilities'),'');
  v_schedule := nullif(btrim(p_offer->>'schedule'),'');
  v_payment_terms := nullif(btrim(p_offer->>'payment_terms'),'');
  v_results := nullif(btrim(p_offer->>'results'),'');
  v_limitations := nullif(btrim(p_offer->>'limitations'),'');

  if v_title is null or length(v_title) < 3 or length(v_title) > 180
     or v_goal is null or v_expert_responsibilities is null
     or v_farmer_responsibilities is null or v_schedule is null
     or v_payment_terms is null or v_results is null or v_limitations is null
     or v_amount is null or v_amount < 0
     or v_currency !~ '^[A-Z]{3}$'
     or v_pricing_model not in ('fixed_fee','milestone','subscription','per_use','result_based','hybrid')
     or v_start_at is null or v_end_at is null or v_end_at <= v_start_at then
    raise exception 'offer_fields_invalid_or_incomplete' using errcode = '22023';
  end if;

  v_terms := jsonb_build_object(
    'schema_version', 1,
    'shared_goal', v_goal,
    'expert_responsibilities', v_expert_responsibilities,
    'farmer_responsibilities', v_farmer_responsibilities,
    'schedule', v_schedule,
    'payment_terms', v_payment_terms,
    'results', v_results,
    'limitations', v_limitations,
    'request_subject', v_request.subject
  );

  insert into public.service_contracts (
    farmer_user_id, expert_profile_id, service_type, title, description,
    status, pricing_model, currency_code, base_amount,
    platform_fee_model, platform_fee_rate, result_definition,
    payment_schedule, terms_snapshot, version, start_at, end_at,
    proposed_at, farm_id, source_request_id
  ) values (
    v_request.requester_user_id, v_expert_profile_id, 'human_expert',
    v_title, v_description, 'proposed', v_pricing_model, v_currency,
    v_amount, 'none', 0,
    jsonb_build_object('description',v_results,'limitations',v_limitations),
    jsonb_build_object('summary',v_payment_terms,'schedule',v_schedule),
    v_terms, 1, v_start_at, v_end_at, now(), v_request.farm_id, v_request.id
  ) returning id into v_contract_id;

  insert into public.contract_audit_events (
    contract_id, actor_user_id, event_type, event_payload
  ) values (
    v_contract_id, v_actor, 'expert_offer_proposed',
    jsonb_build_object('version',1,'terms_snapshot',v_terms,'platform_fee',0)
  );

  return v_contract_id;
end;
$function$;

revoke all on function public.create_expert_partnership_offer(uuid,jsonb) from public;
revoke all on function public.create_expert_partnership_offer(uuid,jsonb) from anon;
grant execute on function public.create_expert_partnership_offer(uuid,jsonb) to authenticated;
