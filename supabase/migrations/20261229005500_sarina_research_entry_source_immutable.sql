-- 20261229005500_sarina_research_entry_source_immutable.sql


create or replace function public.guard_export_case_entry_provenance()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if current_user = 'authenticated' then
    if tg_op = 'INSERT' then
      if new.source_kind not in ('farmer_declared','unknown') then
        raise exception 'SOURCE_KIND_REQUIRES_TRUSTED_WORKFLOW';
      end if;
      if new.review_status <> 'pending_review' then
        raise exception 'INITIAL_REVIEW_STATUS_MUST_BE_PENDING';
      end if;
      if new.confidence is not null then
        raise exception 'CONFIDENCE_REQUIRES_TRUSTED_WORKFLOW';
      end if;
      if new.source_research_request_id is not null
        or new.source_research_section is not null
        or new.source_research_item_index is not null then
        raise exception 'RESEARCH_PROVENANCE_REQUIRES_TRUSTED_WORKFLOW';
      end if;
    else
      if new.source_kind is distinct from old.source_kind then
        raise exception 'SOURCE_KIND_IS_IMMUTABLE_FOR_FARMER_EDITS';
      end if;
      if new.confidence is distinct from old.confidence then
        raise exception 'CONFIDENCE_REQUIRES_TRUSTED_WORKFLOW';
      end if;
      if new.source_research_request_id is distinct from old.source_research_request_id
        or new.source_research_section is distinct from old.source_research_section
        or new.source_research_item_index is distinct from old.source_research_item_index then
        raise exception 'RESEARCH_PROVENANCE_IS_IMMUTABLE';
      end if;
      if old.source_kind = 'market_research' and (
        new.title is distinct from old.title
        or new.details is distinct from old.details
        or new.source_name is distinct from old.source_name
        or new.source_url is distinct from old.source_url
        or new.source_checked_at is distinct from old.source_checked_at
        or new.country_or_market is distinct from old.country_or_market
      ) then
        raise exception 'RESEARCH_SOURCE_CONTENT_IS_IMMUTABLE';
      end if;
    end if;
  end if;
  return new;
end;
$function$;
