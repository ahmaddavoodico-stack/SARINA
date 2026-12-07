-- SARINA: age- and region-aware crop productivity reference baselines.
-- Additive only: existing benchmark records remain valid but are not treated as age-matched
-- until their age range and per-tree/per-area basis are curated.
begin;

insert into public.farm_productivity_metric_definitions
(metric_code,metric_family,label_fa,label_en,default_unit,description_fa,is_core,sort_order,is_active)
values
('yield_per_tree','production','عملکرد سالانه هر درخت','Annual yield per tree','kg/tree/year',
 'برداشت سالانه هر درخت؛ باید رقم، سن درخت، منطقه، دوره برداشت و روش اندازه‌گیری مشخص باشد.',true,15,true)
on conflict (metric_code) do update set
 metric_family=excluded.metric_family,
 label_fa=excluded.label_fa,
 label_en=excluded.label_en,
 default_unit=excluded.default_unit,
 description_fa=excluded.description_fa,
 is_core=true,
 sort_order=excluded.sort_order,
 is_active=true;

alter table public.farm_productivity_benchmarks
 add column if not exists age_min_years smallint,
 add column if not exists age_max_years smallint,
 add column if not exists benchmark_basis text not null default 'unspecified',
 add column if not exists methodology_notes text;

do $$
begin
 if not exists(select 1 from pg_constraint where conname='farm_productivity_benchmarks_age_range_check') then
  alter table public.farm_productivity_benchmarks
   add constraint farm_productivity_benchmarks_age_range_check
   check ((age_min_years is null or age_min_years >= 0)
      and (age_max_years is null or age_max_years >= 0)
      and (age_min_years is null or age_max_years is null or age_max_years >= age_min_years));
 end if;
 if not exists(select 1 from pg_constraint where conname='farm_productivity_benchmarks_basis_check') then
  alter table public.farm_productivity_benchmarks
   add constraint farm_productivity_benchmarks_basis_check
   check (benchmark_basis in ('unspecified','per_tree','per_hectare','per_farm'));
 end if;
end $$;

create index if not exists farm_productivity_benchmarks_age_match_idx
 on public.farm_productivity_benchmarks(metric_code,crop_code,variety_code,region_code,age_min_years,age_max_years)
 where status='published';

-- Only verified SARINA administrators may curate or publish benchmark references.
drop policy if exists productivity_benchmarks_admin_manage on public.farm_productivity_benchmarks;
create policy productivity_benchmarks_admin_manage on public.farm_productivity_benchmarks
 for all to authenticated
 using (coalesce(public.is_sarina_admin(),false))
 with check (coalesce(public.is_sarina_admin(),false));
grant insert,update,delete on public.farm_productivity_benchmarks to authenticated;

commit;
