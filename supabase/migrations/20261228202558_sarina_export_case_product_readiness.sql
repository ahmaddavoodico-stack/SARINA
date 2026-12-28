begin;

alter table public.sarina_export_cases
  add column if not exists product_description text,
  add column if not exists target_quantity numeric(18,3),
  add column if not exists target_quantity_unit text,
  add column if not exists harvest_window_start date,
  add column if not exists harvest_window_end date,
  add column if not exists quality_readiness_status text not null default 'not_assessed',
  add column if not exists packaging_readiness_status text not null default 'not_assessed',
  add column if not exists packaging_notes text,
  add column if not exists certifications text[] not null default '{}',
  add column if not exists cold_chain_required boolean;

do $$
begin
  if not exists (select 1 from pg_constraint where conname='sarina_export_cases_quality_readiness_check' and conrelid='public.sarina_export_cases'::regclass) then
    alter table public.sarina_export_cases add constraint sarina_export_cases_quality_readiness_check
      check (quality_readiness_status in ('not_assessed','farmer_declared','documents_available','specialist_review_requested'));
  end if;
  if not exists (select 1 from pg_constraint where conname='sarina_export_cases_packaging_readiness_check' and conrelid='public.sarina_export_cases'::regclass) then
    alter table public.sarina_export_cases add constraint sarina_export_cases_packaging_readiness_check
      check (packaging_readiness_status in ('not_assessed','in_progress','ready'));
  end if;
  if not exists (select 1 from pg_constraint where conname='sarina_export_cases_target_quantity_check' and conrelid='public.sarina_export_cases'::regclass) then
    alter table public.sarina_export_cases add constraint sarina_export_cases_target_quantity_check
      check (target_quantity is null or target_quantity > 0);
  end if;
  if not exists (select 1 from pg_constraint where conname='sarina_export_cases_harvest_window_check' and conrelid='public.sarina_export_cases'::regclass) then
    alter table public.sarina_export_cases add constraint sarina_export_cases_harvest_window_check
      check (harvest_window_start is null or harvest_window_end is null or harvest_window_start <= harvest_window_end);
  end if;
end
$$;

comment on column public.sarina_export_cases.quality_readiness_status is
  'Farmer-controlled readiness states only. Specialist verification is recorded separately as a reviewed dossier entry and cannot be self-declared through this field.';
comment on column public.sarina_export_cases.certifications is
  'Names of certificates claimed or held for this product. Each certificate and its current validity must be separately evidenced in the private dossier.';
comment on column public.sarina_export_cases.cold_chain_required is
  'Farmer or specialist assessment of whether controlled-temperature handling is required; null means not yet assessed.';

commit;