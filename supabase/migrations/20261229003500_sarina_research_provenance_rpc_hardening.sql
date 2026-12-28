-- 20261229003500_sarina_research_provenance_rpc_hardening.sql


create or replace function public.sarina_promote_export_research_item(
  p_case_id uuid,
  p_research_request_id uuid,
  p_section text,
  p_item_index integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_owner uuid;
  v_report jsonb;
  v_items jsonb;
  v_item jsonb;
  v_title text;
  v_source_url text;
  v_source_name text;
  v_checked_at timestamptz;
  v_confidence numeric;
  v_entry_type text;
  v_entry_id uuid;
begin
  v_owner := public.current_sarina_user_id();
  if v_owner is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_item_index is null or p_item_index < 0 or p_item_index > 100 then raise exception 'INVALID_RESEARCH_ITEM_INDEX'; end if;
  if p_section not in (
    'demand_signals','buyer_segments','price_benchmarks','competitor_products',
    'destination_regulations','quality_and_packaging_expectations',
    'logistics_and_cold_chain','export_cost_components','research_gaps',
    'potential_leads','recommended_next_actions'
  ) then raise exception 'RESEARCH_SECTION_NOT_ALLOWED'; end if;

  select d.structured_report into v_report
  from public.sarina_export_cases c
  join public.sarina_export_case_research_links l
    on l.case_id = c.id and l.owner_user_id = v_owner and l.research_request_id = p_research_request_id
  join public.sarina_manus_market_research_requests r
    on r.id = l.research_request_id and r.owner_user_id = v_owner
  join public.sarina_manus_market_research_drafts d
    on d.id = r.report_draft_id and d.status = 'pending_review'
  where c.id = p_case_id and c.owner_user_id = v_owner;
  if not found or v_report is null then raise exception 'LINKED_STRUCTURED_REPORT_NOT_FOUND'; end if;

  v_items := v_report -> p_section;
  if jsonb_typeof(v_items) <> 'array' then raise exception 'RESEARCH_SECTION_NOT_AN_ARRAY'; end if;
  v_item := v_items -> p_item_index;
  if v_item is null or jsonb_typeof(v_item) <> 'object' then raise exception 'RESEARCH_ITEM_NOT_FOUND'; end if;

  v_title := left(coalesce(
    nullif(v_item ->> 'claim',''), nullif(v_item ->> 'requirement',''),
    nullif(v_item ->> 'action',''), nullif(v_item ->> 'name',''),
    nullif(v_item ->> 'component',''), nullif(v_item ->> 'question',''),
    nullif(v_item ->> 'signal',''), 'یافته پژوهش بازار'
  ), 180);
  v_source_url := case when coalesce(v_item ->> 'source_url','') like 'https://%' then v_item ->> 'source_url' else null end;
  v_source_name := nullif(v_item ->> 'source_name','');
  v_checked_at := case
    when coalesce(v_item ->> 'checked_at','') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T'
    then (v_item ->> 'checked_at')::timestamptz else null end;
  v_confidence := case
    when coalesce(v_item ->> 'confidence','') ~ '^(0([.][0-9]+)?|1([.]0+)?)$'
    then (v_item ->> 'confidence')::numeric else null end;
  v_entry_type := case
    when p_section = 'destination_regulations' then 'requirement'
    when p_section = 'research_gaps' then 'field_research'
    when p_section = 'recommended_next_actions' then 'note'
    else 'field_research'
  end;

  insert into public.sarina_export_case_entries (
    case_id, owner_user_id, created_by, entry_type, evidence_status, responsible_party,
    title, details, source_name, source_url, source_checked_at, country_or_market,
    source_kind, confidence, review_status, source_research_request_id,
    source_research_section, source_research_item_index
  )
  values (
    p_case_id, v_owner, v_owner, v_entry_type,
    case when v_item ->> 'evidence_status' = 'unknown' then 'unknown' else 'needs_current_review' end,
    'sarina', v_title,
    jsonb_build_object(
      'research_section', p_section, 'research_item', v_item,
      'human_review_required', true, 'verified', false,
      'note', 'این مورد از پیش‌نویس پژوهشی Manus آمده و هنوز تأیید انسانی نشده است.'
    )::text,
    v_source_name, v_source_url, v_checked_at,
    nullif(coalesce(v_item ->> 'market', v_item ->> 'jurisdiction'), ''),
    'market_research', v_confidence, 'pending_review',
    p_research_request_id, p_section, p_item_index
  )
  on conflict (case_id, source_research_request_id, source_research_section, source_research_item_index)
    where source_research_request_id is not null do nothing
  returning id into v_entry_id;

  if v_entry_id is null then
    select id into v_entry_id from public.sarina_export_case_entries
    where case_id = p_case_id and source_research_request_id = p_research_request_id
      and source_research_section = p_section and source_research_item_index = p_item_index
    limit 1;
  end if;
  return v_entry_id;
end;
$function$;

revoke all on function public.sarina_list_export_case_research(uuid) from public, anon;
grant execute on function public.sarina_list_export_case_research(uuid) to authenticated;
revoke all on function public.sarina_promote_export_research_item(uuid,uuid,text,integer) from public, anon;
grant execute on function public.sarina_promote_export_research_item(uuid,uuid,text,integer) to authenticated;
