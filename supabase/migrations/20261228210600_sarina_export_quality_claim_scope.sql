begin;
alter table public.sarina_export_cases drop constraint if exists sarina_export_cases_quality_readiness_check;
alter table public.sarina_export_cases add constraint sarina_export_cases_quality_readiness_check
  check (quality_readiness_status in ('not_assessed','farmer_declared','documents_available','specialist_review_requested'));
comment on column public.sarina_export_cases.quality_readiness_status is
  'Farmer-controlled readiness states only. Specialist verification is recorded separately as a reviewed dossier entry and cannot be self-declared through this field.';
commit;