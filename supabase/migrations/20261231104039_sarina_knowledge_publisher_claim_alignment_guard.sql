-- Keep the GitHub migration source synchronized with the applied production migration.
CREATE OR REPLACE FUNCTION public.admin_publish_sarina_market_research_selection(p_draft_id uuid, p_selected_finding_indices integer[], p_product_name text, p_variety text, p_destination_markets text[] DEFAULT '{}'::text[], p_valid_until date DEFAULT NULL::date, p_quality_score integer DEFAULT NULL::integer, p_score_breakdown jsonb DEFAULT NULL::jsonb, p_review_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  draft_row public.sarina_manus_market_research_drafts%rowtype;
  reviewer_id uuid;
  selected_findings jsonb;
  selected_sources jsonb;
  selected_summary text;
  selected_count integer;
  source_count integer;
  valid_until_value date;
  product_key_value text;
  variety_key_value text;
  market_scope_key_value text;
  normalized_markets text[];
  next_version integer;
  version_id uuid;
  idx integer;
  evidence_item jsonb;
  source_ref integer;
  source_item jsonb;
  source_indexes integer[] := '{}';
  review_note_value text;
begin
  if not public.is_sarina_admin() then
    raise exception 'ADMIN_ACCESS_REQUIRED' using errcode = '42501';
  end if;
  if p_product_name is null or char_length(btrim(p_product_name)) not between 1 and 160 then
    raise exception 'PRODUCT_NAME_REQUIRED' using errcode = '22023';
  end if;
  if p_review_note is null or char_length(btrim(p_review_note)) not between 10 and 2400 then
    raise exception 'REVIEW_NOTE_REQUIRED' using errcode = '22023';
  end if;
  review_note_value := btrim(p_review_note)
    || E'\n\nامتیاز کیفیت: ' || p_quality_score::text || '/100'
    || E'\nجزئیات امتیاز: ' || p_score_breakdown::text;
  if char_length(review_note_value) > 3000 then
    raise exception 'REVIEW_NOTE_TOO_LONG_WITH_SCORE_BREAKDOWN' using errcode = '22023';
  end if;
  if p_quality_score is null or p_quality_score < 80 or p_quality_score > 100 then
    raise exception 'QUALITY_SCORE_MUST_BE_AT_LEAST_80' using errcode = '22023';
  end if;
  if jsonb_typeof(p_score_breakdown) <> 'object'
     or jsonb_typeof(p_score_breakdown->'source_quality') <> 'number'
     or jsonb_typeof(p_score_breakdown->'direct_support') <> 'number'
     or jsonb_typeof(p_score_breakdown->'applicability') <> 'number'
     or jsonb_typeof(p_score_breakdown->'freshness') <> 'number'
     or jsonb_typeof(p_score_breakdown->'practical_value') <> 'number'
     or jsonb_typeof(p_score_breakdown->'limitations') <> 'number' then
    raise exception 'COMPLETE_SCORE_BREAKDOWN_REQUIRED' using errcode = '22023';
  end if;
  if (p_score_breakdown->>'source_quality')::numeric not between 0 and 25
     or (p_score_breakdown->>'direct_support')::numeric not between 0 and 20
     or (p_score_breakdown->>'applicability')::numeric not between 0 and 20
     or (p_score_breakdown->>'freshness')::numeric not between 0 and 15
     or (p_score_breakdown->>'practical_value')::numeric not between 0 and 10
     or (p_score_breakdown->>'limitations')::numeric not between 0 and 10
     or (p_score_breakdown->>'source_quality')::numeric
       + (p_score_breakdown->>'direct_support')::numeric
       + (p_score_breakdown->>'applicability')::numeric
       + (p_score_breakdown->>'freshness')::numeric
       + (p_score_breakdown->>'practical_value')::numeric
       + (p_score_breakdown->>'limitations')::numeric <> p_quality_score then
    raise exception 'INVALID_SCORE_BREAKDOWN' using errcode = '22023';
  end if;
  if coalesce(array_length(p_selected_finding_indices, 1), 0) < 1
     or array_length(p_selected_finding_indices, 1) > 30 then
    raise exception 'SELECT_AT_LEAST_ONE_FINDING' using errcode = '22023';
  end if;
  if cardinality(p_selected_finding_indices) <> (
    select count(distinct u.value) from unnest(p_selected_finding_indices) as u(value)
  ) then
    raise exception 'DUPLICATE_FINDING_INDEX' using errcode = '22023';
  end if;

  select * into draft_row
  from public.sarina_manus_market_research_drafts
  where id = p_draft_id
  for update;
  if not found then
    raise exception 'MARKET_RESEARCH_DRAFT_NOT_FOUND' using errcode = 'P0002';
  end if;
  if draft_row.status not in ('pending_review','approved') then
    raise exception 'MARKET_RESEARCH_DRAFT_NOT_REVIEWABLE' using errcode = '22023';
  end if;
  if lower(draft_row.market_scope) like '%agronomic evidence%' then
    raise exception 'AGRONOMY_REPORT_CANNOT_USE_MARKET_PUBLISHER' using errcode = '22023';
  end if;
  if jsonb_typeof(draft_row.findings) <> 'array' then
    raise exception 'RESEARCH_FINDINGS_REQUIRED' using errcode = '22023';
  end if;
  if jsonb_typeof(draft_row.structured_report) <> 'object'
     or jsonb_typeof(draft_row.structured_report->'finding_evidence') <> 'array'
     or jsonb_typeof(draft_row.structured_report->'sources') <> 'array' then
    raise exception 'FINDING_LEVEL_EVIDENCE_REQUIRED' using errcode = '22023';
  end if;

  select u.id into reviewer_id
  from public.users u
  where u.auth_user_id = auth.uid()
  limit 1;
  if reviewer_id is null then
    raise exception 'SARINA_REVIEWER_PROFILE_REQUIRED' using errcode = '42501';
  end if;

  foreach idx in array p_selected_finding_indices loop
    if idx < 0 or idx >= jsonb_array_length(draft_row.findings) then
      raise exception 'FINDING_INDEX_OUT_OF_RANGE' using errcode = '22023';
    end if;
    select evidence.value into evidence_item
    from jsonb_array_elements(draft_row.structured_report->'finding_evidence') as evidence(value)
    where (evidence.value->>'finding_index') ~ '^[0-9]+$'
      and (evidence.value->>'finding_index')::integer = idx
    limit 1;
    if evidence_item is null then
      raise exception 'SELECTED_FINDING_HAS_NO_EVIDENCE_MAP' using errcode = '22023';
    end if;
    if btrim(coalesce(evidence_item->>'claim','')) is distinct from btrim(coalesce(draft_row.findings->>idx,'')) then
      raise exception 'FINDING_EVIDENCE_CLAIM_MISMATCH' using errcode = '22023';
    end if;
    if evidence_item->>'evidence_status' <> 'supported' then
      raise exception 'SELECTED_FINDING_NOT_FULLY_SUPPORTED' using errcode = '22023';
    end if;
    if evidence_item->>'risk_level' = 'high' then
      raise exception 'HIGH_RISK_FINDING_REQUIRES_SPECIALIST_REVIEW' using errcode = '22023';
    end if;
    if jsonb_typeof(evidence_item->'source_refs') <> 'array'
       or jsonb_array_length(evidence_item->'source_refs') < 1 then
      raise exception 'SELECTED_FINDING_SOURCE_REQUIRED' using errcode = '22023';
    end if;
    for source_ref in
      select refs.value::integer
      from jsonb_array_elements_text(evidence_item->'source_refs') as refs(value)
    loop
      if source_ref < 0 or source_ref >= jsonb_array_length(draft_row.structured_report->'sources') then
        raise exception 'SOURCE_REFERENCE_OUT_OF_RANGE' using errcode = '22023';
      end if;
      source_item := draft_row.structured_report->'sources'->source_ref;
      if coalesce(source_item->>'url','') !~ '^https://[^[:space:]]+$' then
        raise exception 'SELECTED_FINDING_SOURCE_MUST_BE_HTTPS' using errcode = '22023';
      end if;
      source_indexes := array_append(source_indexes, source_ref);
    end loop;
  end loop;

  select jsonb_agg(draft_row.findings->selected.idx order by selected.idx)
  into selected_findings
  from unnest(p_selected_finding_indices) as selected(idx);

  select string_agg(draft_row.findings->>selected.idx, E'\n' order by selected.idx)
  into selected_summary
  from unnest(p_selected_finding_indices) as selected(idx);

  select jsonb_agg(draft_row.structured_report->'sources'->refs.source_index order by refs.source_index)
  into selected_sources
  from (
    select distinct unnest(source_indexes) as source_index
  ) refs;

  selected_count := jsonb_array_length(selected_findings);
  source_count := jsonb_array_length(coalesce(selected_sources, '[]'::jsonb));
  if source_count < 1 then
    raise exception 'SELECTED_SOURCES_REQUIRED' using errcode = '22023';
  end if;

  select coalesce(array_agg(distinct lower(btrim(markets.market)) order by lower(btrim(markets.market))), '{}')
  into normalized_markets
  from unnest(coalesce(p_destination_markets, '{}')) as markets(market)
  where length(btrim(markets.market)) between 2 and 80;

  product_key_value := lower(regexp_replace(btrim(p_product_name), '[[:space:]]+', ' ', 'g'));
  variety_key_value := lower(regexp_replace(coalesce(btrim(p_variety), ''), '[[:space:]]+', ' ', 'g'));
  market_scope_key_value := lower(regexp_replace(btrim(draft_row.market_scope), '[[:space:]]+', ' ', 'g'));
  valid_until_value := coalesce(p_valid_until, current_date + 90);
  if valid_until_value < current_date or valid_until_value > current_date + 365 then
    raise exception 'VALIDITY_MUST_BE_WITHIN_365_DAYS' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(
    product_key_value || '|' || variety_key_value || '|' || market_scope_key_value, 0
  ));
  if exists (
    select 1 from public.sarina_market_intelligence_versions
    where source_draft_id = p_draft_id
  ) then
    select id, version_no into version_id, next_version
    from public.sarina_market_intelligence_versions
    where source_draft_id = p_draft_id;
    return jsonb_build_object('ok', true, 'status', 'already_published', 'version_id', version_id, 'version_no', next_version);
  end if;

  update public.sarina_market_intelligence_versions
  set status = 'superseded'
  where product_key = product_key_value
    and variety_key = variety_key_value
    and market_scope_key = market_scope_key_value
    and status = 'published';

  select coalesce(max(version_no), 0) + 1 into next_version
  from public.sarina_market_intelligence_versions
  where product_key = product_key_value
    and variety_key = variety_key_value
    and market_scope_key = market_scope_key_value;

  insert into public.sarina_market_intelligence_versions (
    product_name, variety, market_scope, destination_markets, summary,
    findings, sources, recommendations, source_draft_id, version_no,
    confidence, evidence_checked_at, valid_until, status, review_note,
    reviewed_by, reviewed_at, published_at
  ) values (
    btrim(p_product_name), nullif(btrim(coalesce(p_variety,'')), ''),
    draft_row.market_scope, normalized_markets,
    left(coalesce(selected_summary, draft_row.summary), 8000),
    selected_findings, selected_sources, '[]'::jsonb, p_draft_id, next_version,
    (p_quality_score::numeric / 100), now(), valid_until_value, 'published',
    review_note_value, reviewer_id, now(), now()
  )
  returning id into version_id;

  return jsonb_build_object(
    'ok', true, 'status', 'published_selected_findings', 'version_id', version_id,
    'version_no', next_version, 'selected_finding_count', selected_count,
    'selected_source_count', source_count,
    'selected_finding_indices', to_jsonb(p_selected_finding_indices),
    'valid_until', valid_until_value,
    'destination_markets', to_jsonb(normalized_markets)
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.service_publish_sarina_market_research_selection(p_draft_id uuid, p_selected_finding_indices integer[], p_product_name text, p_variety text, p_destination_markets text[] DEFAULT '{}'::text[], p_valid_until date DEFAULT NULL::date, p_quality_score integer DEFAULT NULL::integer, p_score_breakdown jsonb DEFAULT NULL::jsonb, p_review_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  draft_row public.sarina_manus_market_research_drafts%rowtype;
  reviewer_id uuid;
  selected_findings jsonb;
  selected_sources jsonb;
  selected_summary text;
  selected_count integer;
  source_count integer;
  valid_until_value date;
  product_key_value text;
  variety_key_value text;
  market_scope_key_value text;
  normalized_markets text[];
  next_version integer;
  version_id uuid;
  idx integer;
  evidence_item jsonb;
  source_ref integer;
  source_item jsonb;
  source_indexes integer[] := '{}';
  review_note_value text;
begin
  if session_user <> 'postgres'
     and coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'SERVICE_REVIEW_ACCESS_REQUIRED' using errcode = '42501';
  end if;
  if p_product_name is null or char_length(btrim(p_product_name)) not between 1 and 160 then
    raise exception 'PRODUCT_NAME_REQUIRED' using errcode = '22023';
  end if;
  if p_review_note is null or char_length(btrim(p_review_note)) not between 10 and 2400 then
    raise exception 'REVIEW_NOTE_REQUIRED' using errcode = '22023';
  end if;
  review_note_value := btrim(p_review_note)
    || E'\n\nامتیاز کیفیت: ' || p_quality_score::text || '/100'
    || E'\nجزئیات امتیاز: ' || p_score_breakdown::text;
  if char_length(review_note_value) > 3000 then
    raise exception 'REVIEW_NOTE_TOO_LONG_WITH_SCORE_BREAKDOWN' using errcode = '22023';
  end if;
  if p_quality_score is null or p_quality_score < 80 or p_quality_score > 100 then
    raise exception 'QUALITY_SCORE_MUST_BE_AT_LEAST_80' using errcode = '22023';
  end if;
  if jsonb_typeof(p_score_breakdown) <> 'object'
     or jsonb_typeof(p_score_breakdown->'source_quality') <> 'number'
     or jsonb_typeof(p_score_breakdown->'direct_support') <> 'number'
     or jsonb_typeof(p_score_breakdown->'applicability') <> 'number'
     or jsonb_typeof(p_score_breakdown->'freshness') <> 'number'
     or jsonb_typeof(p_score_breakdown->'practical_value') <> 'number'
     or jsonb_typeof(p_score_breakdown->'limitations') <> 'number' then
    raise exception 'COMPLETE_SCORE_BREAKDOWN_REQUIRED' using errcode = '22023';
  end if;
  if (p_score_breakdown->>'source_quality')::numeric not between 0 and 25
     or (p_score_breakdown->>'direct_support')::numeric not between 0 and 20
     or (p_score_breakdown->>'applicability')::numeric not between 0 and 20
     or (p_score_breakdown->>'freshness')::numeric not between 0 and 15
     or (p_score_breakdown->>'practical_value')::numeric not between 0 and 10
     or (p_score_breakdown->>'limitations')::numeric not between 0 and 10
     or (p_score_breakdown->>'source_quality')::numeric
       + (p_score_breakdown->>'direct_support')::numeric
       + (p_score_breakdown->>'applicability')::numeric
       + (p_score_breakdown->>'freshness')::numeric
       + (p_score_breakdown->>'practical_value')::numeric
       + (p_score_breakdown->>'limitations')::numeric <> p_quality_score then
    raise exception 'INVALID_SCORE_BREAKDOWN' using errcode = '22023';
  end if;
  if coalesce(array_length(p_selected_finding_indices, 1), 0) < 1
     or array_length(p_selected_finding_indices, 1) > 30 then
    raise exception 'SELECT_AT_LEAST_ONE_FINDING' using errcode = '22023';
  end if;
  if cardinality(p_selected_finding_indices) <> (
    select count(distinct u.value) from unnest(p_selected_finding_indices) as u(value)
  ) then
    raise exception 'DUPLICATE_FINDING_INDEX' using errcode = '22023';
  end if;

  select * into draft_row
  from public.sarina_manus_market_research_drafts
  where id = p_draft_id
  for update;
  if not found then
    raise exception 'MARKET_RESEARCH_DRAFT_NOT_FOUND' using errcode = 'P0002';
  end if;
  if draft_row.status not in ('pending_review','approved') then
    raise exception 'MARKET_RESEARCH_DRAFT_NOT_REVIEWABLE' using errcode = '22023';
  end if;
  if lower(draft_row.market_scope) like '%agronomic evidence%' then
    raise exception 'AGRONOMY_REPORT_CANNOT_USE_MARKET_PUBLISHER' using errcode = '22023';
  end if;
  if jsonb_typeof(draft_row.findings) <> 'array' then
    raise exception 'RESEARCH_FINDINGS_REQUIRED' using errcode = '22023';
  end if;
  if jsonb_typeof(draft_row.structured_report) <> 'object'
     or jsonb_typeof(draft_row.structured_report->'finding_evidence') <> 'array'
     or jsonb_typeof(draft_row.structured_report->'sources') <> 'array' then
    raise exception 'FINDING_LEVEL_EVIDENCE_REQUIRED' using errcode = '22023';
  end if;

  reviewer_id := null;

  foreach idx in array p_selected_finding_indices loop
    if idx < 0 or idx >= jsonb_array_length(draft_row.findings) then
      raise exception 'FINDING_INDEX_OUT_OF_RANGE' using errcode = '22023';
    end if;
    select evidence.value into evidence_item
    from jsonb_array_elements(draft_row.structured_report->'finding_evidence') as evidence(value)
    where (evidence.value->>'finding_index') ~ '^[0-9]+$'
      and (evidence.value->>'finding_index')::integer = idx
    limit 1;
    if evidence_item is null then
      raise exception 'SELECTED_FINDING_HAS_NO_EVIDENCE_MAP' using errcode = '22023';
    end if;
    if btrim(coalesce(evidence_item->>'claim','')) is distinct from btrim(coalesce(draft_row.findings->>idx,'')) then
      raise exception 'FINDING_EVIDENCE_CLAIM_MISMATCH' using errcode = '22023';
    end if;
    if evidence_item->>'evidence_status' <> 'supported' then
      raise exception 'SELECTED_FINDING_NOT_FULLY_SUPPORTED' using errcode = '22023';
    end if;
    if evidence_item->>'risk_level' = 'high' then
      raise exception 'HIGH_RISK_FINDING_REQUIRES_SPECIALIST_REVIEW' using errcode = '22023';
    end if;
    if jsonb_typeof(evidence_item->'source_refs') <> 'array'
       or jsonb_array_length(evidence_item->'source_refs') < 1 then
      raise exception 'SELECTED_FINDING_SOURCE_REQUIRED' using errcode = '22023';
    end if;
    for source_ref in
      select refs.value::integer
      from jsonb_array_elements_text(evidence_item->'source_refs') as refs(value)
    loop
      if source_ref < 0 or source_ref >= jsonb_array_length(draft_row.structured_report->'sources') then
        raise exception 'SOURCE_REFERENCE_OUT_OF_RANGE' using errcode = '22023';
      end if;
      source_item := draft_row.structured_report->'sources'->source_ref;
      if coalesce(source_item->>'url','') !~ '^https://[^[:space:]]+$' then
        raise exception 'SELECTED_FINDING_SOURCE_MUST_BE_HTTPS' using errcode = '22023';
      end if;
      source_indexes := array_append(source_indexes, source_ref);
    end loop;
  end loop;

  select jsonb_agg(draft_row.findings->selected.idx order by selected.idx)
  into selected_findings
  from unnest(p_selected_finding_indices) as selected(idx);

  select string_agg(draft_row.findings->>selected.idx, E'\n' order by selected.idx)
  into selected_summary
  from unnest(p_selected_finding_indices) as selected(idx);

  select jsonb_agg(draft_row.structured_report->'sources'->refs.source_index order by refs.source_index)
  into selected_sources
  from (
    select distinct unnest(source_indexes) as source_index
  ) refs;

  selected_count := jsonb_array_length(selected_findings);
  source_count := jsonb_array_length(coalesce(selected_sources, '[]'::jsonb));
  if source_count < 1 then
    raise exception 'SELECTED_SOURCES_REQUIRED' using errcode = '22023';
  end if;

  select coalesce(array_agg(distinct lower(btrim(markets.market)) order by lower(btrim(markets.market))), '{}')
  into normalized_markets
  from unnest(coalesce(p_destination_markets, '{}')) as markets(market)
  where length(btrim(markets.market)) between 2 and 80;

  product_key_value := lower(regexp_replace(btrim(p_product_name), '[[:space:]]+', ' ', 'g'));
  variety_key_value := lower(regexp_replace(coalesce(btrim(p_variety), ''), '[[:space:]]+', ' ', 'g'));
  market_scope_key_value := lower(regexp_replace(btrim(draft_row.market_scope), '[[:space:]]+', ' ', 'g'));
  valid_until_value := coalesce(p_valid_until, current_date + 90);
  if valid_until_value < current_date or valid_until_value > current_date + 365 then
    raise exception 'VALIDITY_MUST_BE_WITHIN_365_DAYS' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(
    product_key_value || '|' || variety_key_value || '|' || market_scope_key_value, 0
  ));
  if exists (
    select 1 from public.sarina_market_intelligence_versions
    where source_draft_id = p_draft_id
  ) then
    select id, version_no into version_id, next_version
    from public.sarina_market_intelligence_versions
    where source_draft_id = p_draft_id;
    return jsonb_build_object('ok', true, 'status', 'already_published', 'version_id', version_id, 'version_no', next_version);
  end if;

  update public.sarina_market_intelligence_versions
  set status = 'superseded'
  where product_key = product_key_value
    and variety_key = variety_key_value
    and market_scope_key = market_scope_key_value
    and status = 'published';

  select coalesce(max(version_no), 0) + 1 into next_version
  from public.sarina_market_intelligence_versions
  where product_key = product_key_value
    and variety_key = variety_key_value
    and market_scope_key = market_scope_key_value;

  insert into public.sarina_market_intelligence_versions (
    product_name, variety, market_scope, destination_markets, summary,
    findings, sources, recommendations, source_draft_id, version_no,
    confidence, evidence_checked_at, valid_until, status, review_note,
    reviewed_by, reviewed_at, published_at, review_actor, review_assessment
  ) values (
    btrim(p_product_name), nullif(btrim(coalesce(p_variety,'')), ''),
    draft_row.market_scope, normalized_markets,
    left(coalesce(selected_summary, draft_row.summary), 8000),
    selected_findings, selected_sources, '[]'::jsonb, p_draft_id, next_version,
    (p_quality_score::numeric / 100), now(), valid_until_value, 'published',
    review_note_value, null, now(), now(), 'sarina_ai', p_score_breakdown
  )
  returning id into version_id;

  return jsonb_build_object(
    'ok', true, 'status', 'published_selected_findings', 'version_id', version_id,
    'version_no', next_version, 'selected_finding_count', selected_count,
    'selected_source_count', source_count,
    'selected_finding_indices', to_jsonb(p_selected_finding_indices),
    'valid_until', valid_until_value,
    'destination_markets', to_jsonb(normalized_markets)
  );
end;
$function$
;
