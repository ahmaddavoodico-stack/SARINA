-- 20261229002500_sarina_structured_export_research.sql

alter table public.sarina_manus_market_research_drafts
  add column if not exists structured_report jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'sarina_manus_market_research_drafts_structured_report_object') then
    alter table public.sarina_manus_market_research_drafts
      add constraint sarina_manus_market_research_drafts_structured_report_object
      check (structured_report is null or jsonb_typeof(structured_report) = 'object');
  end if;
end $$;

alter table public.sarina_export_case_entries
  add column if not exists source_kind text not null default 'unknown',
  add column if not exists confidence numeric,
  add column if not exists review_status text not null default 'pending_review',
  add column if not exists source_research_request_id uuid references public.sarina_manus_market_research_requests(id) on delete set null,
  add column if not exists source_research_section text,
  add column if not exists source_research_item_index integer;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'sarina_export_case_entries_source_kind_check') then
    alter table public.sarina_export_case_entries add constraint sarina_export_case_entries_source_kind_check
      check (source_kind in ('market_research','farmer_declared','specialist_assessed','buyer_declared','officially_verified','unknown'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'sarina_export_case_entries_confidence_check') then
    alter table public.sarina_export_case_entries add constraint sarina_export_case_entries_confidence_check
      check (confidence is null or (confidence >= 0 and confidence <= 1));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'sarina_export_case_entries_review_status_check') then
    alter table public.sarina_export_case_entries add constraint sarina_export_case_entries_review_status_check
      check (review_status in ('pending_review','accepted','rejected'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'sarina_export_case_entries_research_item_index_check') then
    alter table public.sarina_export_case_entries add constraint sarina_export_case_entries_research_item_index_check
      check (source_research_item_index is null or source_research_item_index >= 0);
  end if;
end $$;

create unique index if not exists sarina_export_case_entries_research_item_unique
  on public.sarina_export_case_entries(case_id, source_research_request_id, source_research_section, source_research_item_index)
  where source_research_request_id is not null;

drop function if exists public.sarina_list_export_case_research(uuid);
create function public.sarina_list_export_case_research(p_case_id uuid)
returns table (
  research_request_id uuid, product_name text, variety text, target_markets text[],
  request_status text, external_task_url text, request_created_at timestamptz,
  report_draft_id uuid, report_title text, report_summary text,
  report_findings jsonb, report_sources jsonb, report_recommendations jsonb,
  report_structured_report jsonb, linked boolean
)
language sql stable security definer set search_path = ''
as $function$
  select r.id, r.product_name, r.variety, r.target_markets, r.status, r.external_task_url,
    r.created_at, d.id, d.title, d.summary, d.findings, d.sources, d.recommendations,
    d.structured_report,
    exists (select 1 from public.sarina_export_case_research_links l
      where l.case_id = c.id and l.research_request_id = r.id)
  from public.sarina_export_cases c
  join public.sarina_manus_market_research_requests r
    on r.owner_user_id = c.owner_user_id
   and lower(trim(r.product_name)) = lower(trim(c.product_name))
  left join public.sarina_manus_market_research_drafts d on d.id = r.report_draft_id
  where c.id = p_case_id and c.owner_user_id = public.current_sarina_user_id()
  order by r.created_at desc limit 30;
$function$;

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
    nullif(v_item ->> 'claim',''),
    nullif(v_item ->> 'requirement',''),
    nullif(v_item ->> 'action',''),
    nullif(v_item ->> 'name',''),
    nullif(v_item ->> 'component',''),
    nullif(v_item ->> 'question',''),
    nullif(v_item ->> 'signal',''),
    'یافته پژوهش بازار'
  ), 180);
  v_source_url := case when coalesce(v_item ->> 'source_url','') like 'https://%' then v_item ->> 'source_url' else null end;
  v_source_name := nullif(v_item ->> 'source_name','');
  v_checked_at := case when coalesce(v_item ->> 'checked_at','') ~ '^\\d{4}-\\d{2}-\\d{2}T'
    then (v_item ->> 'checked_at')::timestamptz else null end;
  v_confidence := case when coalesce(v_item ->> 'confidence','') ~ '^(0(\\.\\d+)?|1(\\.0+)?)$'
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
      'research_section', p_section,
      'research_item', v_item,
      'human_review_required', true,
      'verified', false,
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

revoke all on function public.sarina_promote_export_research_item(uuid,uuid,text,integer) from public, anon;
grant execute on function public.sarina_promote_export_research_item(uuid,uuid,text,integer) to authenticated;
grant select on public.sarina_export_case_entries to authenticated;

comment on column public.sarina_manus_market_research_drafts.structured_report is
  'Versioned structured market research payload from Manus. Private draft only; not verified and not promoted automatically.';
comment on column public.sarina_export_case_entries.source_kind is
  'Origin class of the evidence. Market research is never equivalent to official verification.';
comment on column public.sarina_export_case_entries.review_status is
  'Human review state for a dossier entry. Manus-promoted items always start pending_review.';
