begin;
alter table public.sarina_export_cases drop constraint if exists sarina_export_cases_quality_readiness_check;
alter table public.sarina_export_cases add constraint sarina_export_cases_quality_readiness_check
  check (quality_readiness_status in ('not_assessed','farmer_declared','documents_available'));
comment on column public.sarina_export_cases.quality_readiness_status is
  'Farmer-reported quality information states only. Independent specialist review is represented by a separate accepted assignment and review record, not by a farmer-selected status.';
commit;