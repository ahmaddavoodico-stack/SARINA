-- Partnership drafts and expert-authorized submission of saved drafts.
CREATE OR REPLACE FUNCTION public.create_expert_partnership_offer(p_request_id uuid, p_offer jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
  v_submit boolean;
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
  v_submit := coalesce(nullif(p_offer->>'submit','')::boolean,true);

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
    v_title, v_description, case when v_submit then 'proposed' else 'draft' end,
    v_pricing_model, v_currency, v_amount, 'none', 0,
    jsonb_build_object('description',v_results,'limitations',v_limitations),
    jsonb_build_object('summary',v_payment_terms,'schedule',v_schedule),
    v_terms, 1, v_start_at, v_end_at,
    case when v_submit then now() else null end, v_request.farm_id, v_request.id
  ) returning id into v_contract_id;

  insert into public.contract_audit_events (
    contract_id, actor_user_id, event_type, event_payload
  ) values (
    v_contract_id, v_actor,
    case when v_submit then 'expert_offer_proposed' else 'expert_offer_draft_saved' end,
    jsonb_build_object('version',1,'terms_snapshot',v_terms,'platform_fee',0)
  );

  return v_contract_id;
end;
$function$


CREATE OR REPLACE FUNCTION public.transition_service_contract(p_contract_id uuid, p_actor_user_id uuid, p_action text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_contract public.service_contracts%rowtype;
  v_is_farmer boolean;
  v_is_expert boolean;
  v_expert_assigned_to_request boolean := false;
  v_now timestamptz := now();
  v_new_status text;
  v_invoice_id uuid;
  v_invoice_number text;
begin
  if p_action not in ('propose','accept','cancel') then
    raise exception 'Unsupported contract action' using errcode = '22023';
  end if;
  select * into v_contract from public.service_contracts where id=p_contract_id for update;
  if not found then raise exception 'Contract not found' using errcode = 'P0002'; end if;

  v_is_farmer := v_contract.farmer_user_id=p_actor_user_id;
  v_is_expert := false;
  if v_contract.expert_profile_id is not null then
    select exists(select 1 from public.expert_profiles ep
      where ep.id=v_contract.expert_profile_id and ep.user_id=p_actor_user_id
        and ep.verification_status='verified') into v_is_expert;
  end if;

  if v_is_expert and v_contract.source_request_id is not null then
    select exists(
      select 1
      from public.expert_requests er
      join public.expert_request_assignments a
        on a.request_id=er.id
       and a.expert_profile_id=v_contract.expert_profile_id
       and a.assignment_status='accepted'
      where er.id=v_contract.source_request_id
        and er.assigned_expert_profile_id=v_contract.expert_profile_id
    ) into v_expert_assigned_to_request;
  end if;

  if p_action='propose' then
    if (not v_is_farmer and not v_expert_assigned_to_request) or v_contract.status<>'draft' then
      raise exception 'Only the farmer or assigned verified expert can propose a draft' using errcode='42501';
    end if;
    update public.service_contracts set status='proposed',proposed_at=v_now,updated_at=v_now where id=p_contract_id;
    insert into public.contract_audit_events(contract_id,actor_user_id,event_type,event_payload)
      values(p_contract_id,p_actor_user_id,
        case when v_is_farmer then 'offer_proposed' else 'expert_offer_proposed' end,
        jsonb_build_object('version',v_contract.version,'terms_snapshot',v_contract.terms_snapshot));
    v_new_status:='proposed';

  elsif p_action='accept' then
    if not v_is_farmer and not v_is_expert then
      raise exception 'Actor is not a required contract party' using errcode='42501';
    end if;
    if v_contract.status<>'proposed' then
      raise exception 'Only proposed contracts can be accepted' using errcode='22023';
    end if;

    if v_is_farmer then
      if v_contract.farmer_accepted_at is not null then raise exception 'Farmer has already accepted this version' using errcode='22023'; end if;
      update public.service_contracts set farmer_accepted_at=v_now,updated_at=v_now where id=p_contract_id;
      insert into public.contract_audit_events(contract_id,actor_user_id,event_type,event_payload)
        values(p_contract_id,p_actor_user_id,'farmer_accepted',jsonb_build_object('version',v_contract.version));
    else
      if v_contract.expert_accepted_at is not null then raise exception 'Expert has already accepted this version' using errcode='22023'; end if;
      update public.service_contracts set expert_accepted_at=v_now,updated_at=v_now where id=p_contract_id;
      insert into public.contract_audit_events(contract_id,actor_user_id,event_type,event_payload)
        values(p_contract_id,p_actor_user_id,'expert_accepted',jsonb_build_object('version',v_contract.version));
    end if;

    select * into v_contract from public.service_contracts where id=p_contract_id for update;
    if v_contract.farmer_accepted_at is not null
       and (v_contract.expert_profile_id is null or v_contract.expert_accepted_at is not null) then
      if v_contract.service_type='ai_service' and v_contract.base_amount<>0 then
        raise exception 'SARINA AI services are free in the initial launch stage' using errcode='22023';
      end if;
      update public.service_contracts set status='accepted',updated_at=v_now where id=p_contract_id;
      insert into public.contract_audit_events(contract_id,actor_user_id,event_type,event_payload)
        values(p_contract_id,p_actor_user_id,'contract_fully_accepted',jsonb_build_object('version',v_contract.version));
      v_new_status:='accepted';

      if v_contract.service_type in ('human_expert','hybrid','field_service')
         and v_contract.base_amount>0 then
        select id into v_invoice_id from public.contract_invoices
          where contract_id=p_contract_id and status in ('draft','issued','partially_paid','paid','overdue')
          limit 1;
        if v_invoice_id is null then
          v_invoice_number := 'SAR-'||to_char(v_now,'YYYYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
          insert into public.contract_invoices(
            contract_id,invoice_number,status,currency_code,subtotal,tax_amount,discount_amount,total_amount,tax_status
          ) values (
            p_contract_id,v_invoice_number,'draft',v_contract.currency_code,
            v_contract.base_amount,0,0,v_contract.base_amount,'not_configured'
          ) returning id into v_invoice_id;

          insert into public.contract_invoice_items(
            invoice_id,item_kind,description,quantity,unit_amount,line_total,currency_code
          ) values (
            v_invoice_id,
            case when v_contract.service_type='field_service' then 'field_service' else 'human_expert_service' end,
            case when v_contract.service_type='field_service'
              then 'Agreed field service — '||v_contract.contract_code
              else 'Agreed human expert service — '||v_contract.contract_code end,
            1,v_contract.base_amount,v_contract.base_amount,v_contract.currency_code
          );
          insert into public.contract_audit_events(contract_id,actor_user_id,event_type,event_payload)
            values(p_contract_id,p_actor_user_id,'invoice_draft_created',
              jsonb_build_object('invoice_id',v_invoice_id,'invoice_number',v_invoice_number,
                'amount',v_contract.base_amount,'currency',v_contract.currency_code,
                'tax_status','not_configured','platform_fee',0));
        end if;
      end if;
    else
      v_new_status:='proposed';
    end if;

  else
    if (not v_is_farmer and not v_is_expert) or v_contract.status not in ('draft','proposed') then
      raise exception 'Actor cannot cancel this contract' using errcode='42501';
    end if;
    update public.service_contracts set status='cancelled',cancelled_at=v_now,updated_at=v_now where id=p_contract_id;
    insert into public.contract_audit_events(contract_id,actor_user_id,event_type,event_payload)
      values(p_contract_id,p_actor_user_id,'contract_cancelled',jsonb_build_object('version',v_contract.version));
    v_new_status:='cancelled';
  end if;

  return jsonb_build_object('contract_id',p_contract_id,'status',v_new_status,
    'version',v_contract.version,'invoice_id',v_invoice_id);
end;
$function$

