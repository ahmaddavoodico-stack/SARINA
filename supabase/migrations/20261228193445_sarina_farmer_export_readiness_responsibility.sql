begin;

alter table public.farms
  add column if not exists export_responsibility_mode text,
  add column if not exists export_responsibility_confirmed_at timestamptz;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'farms_export_responsibility_mode_check'
      and conrelid = 'public.farms'::regclass
  ) then
    alter table public.farms
      add constraint farms_export_responsibility_mode_check
      check (
        export_responsibility_mode is null
        or export_responsibility_mode in (
          'farmer_self_managed',
          'specialist_support',
          'shared',
          'undecided'
        )
      );
  end if;
end
$$;

grant select (export_responsibility_mode, export_responsibility_confirmed_at)
  on public.farms to authenticated;
grant update (export_responsibility_mode, export_responsibility_confirmed_at)
  on public.farms to authenticated;

comment on column public.farms.export_responsibility_mode is
  'Farmer-selected export readiness responsibility: self-managed, specialist support, shared, or undecided. This does not certify product quality or legal compliance.';
comment on column public.farms.export_responsibility_confirmed_at is
  'Timestamp when the farm owner last confirmed the export responsibility choice.';

commit;