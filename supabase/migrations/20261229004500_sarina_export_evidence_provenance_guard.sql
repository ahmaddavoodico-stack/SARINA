-- 20261229004500_sarina_export_evidence_provenance_guard.sql


alter table public.sarina_export_case_entries
  alter column source_kind set default 'farmer_declared';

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
    end if;
  end if;
  return new;
end;
$function$;

drop trigger if exists sarina_export_case_entry_provenance_guard on public.sarina_export_case_entries;
create trigger sarina_export_case_entry_provenance_guard
before insert or update on public.sarina_export_case_entries
for each row execute function public.guard_export_case_entry_provenance();

comment on function public.guard_export_case_entry_provenance() is
  'Prevents authenticated farmer-side writes from impersonating Manus, specialist, buyer, or official verification provenance. Trusted SECURITY DEFINER workflows may set controlled provenance.';
