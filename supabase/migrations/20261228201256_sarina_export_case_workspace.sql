begin;

create table if not exists public.sarina_export_cases (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  owner_user_id uuid not null references public.users(id) on delete cascade,
  product_name text not null check (char_length(btrim(product_name)) between 1 and 160),
  variety text,
  destination_markets text[] not null default '{}',
  status text not null default 'draft'
    check (status in ('draft','preparing','researching','market_matching','negotiating','completed','paused','cancelled')),
  responsibility_mode text not null
    check (responsibility_mode in ('farmer_self_managed','specialist_support','shared','undecided')),
  buyer_intro_enabled boolean not null default false,
  buyer_intro_approved_at timestamptz,
  farmer_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not buyer_intro_enabled or buyer_intro_approved_at is not null)
);

create index if not exists sarina_export_cases_owner_updated_idx
  on public.sarina_export_cases(owner_user_id, updated_at desc);
create index if not exists sarina_export_cases_farm_product_idx
  on public.sarina_export_cases(farm_id, lower(btrim(product_name)));

alter table public.sarina_export_cases enable row level security;
revoke all on public.sarina_export_cases from public, anon, authenticated;
grant select, insert, update, delete on public.sarina_export_cases to authenticated;
grant all on public.sarina_export_cases to service_role;

create policy sarina_export_cases_owner_select
  on public.sarina_export_cases for select to authenticated
  using (
    exists (
      select 1 from public.users u
      join public.farms f on f.owner_user_id = u.id
      where u.id = sarina_export_cases.owner_user_id
        and u.auth_user_id = (select auth.uid())
        and f.id = sarina_export_cases.farm_id
    )
  );

create policy sarina_export_cases_owner_insert
  on public.sarina_export_cases for insert to authenticated
  with check (
    exists (
      select 1 from public.users u
      join public.farms f on f.owner_user_id = u.id
      where u.id = sarina_export_cases.owner_user_id
        and u.auth_user_id = (select auth.uid())
        and f.id = sarina_export_cases.farm_id
    )
  );

create policy sarina_export_cases_owner_update
  on public.sarina_export_cases for update to authenticated
  using (
    exists (
      select 1 from public.users u
      join public.farms f on f.owner_user_id = u.id
      where u.id = sarina_export_cases.owner_user_id
        and u.auth_user_id = (select auth.uid())
        and f.id = sarina_export_cases.farm_id
    )
  )
  with check (
    exists (
      select 1 from public.users u
      join public.farms f on f.owner_user_id = u.id
      where u.id = sarina_export_cases.owner_user_id
        and u.auth_user_id = (select auth.uid())
        and f.id = sarina_export_cases.farm_id
    )
  );

create policy sarina_export_cases_owner_delete
  on public.sarina_export_cases for delete to authenticated
  using (
    exists (
      select 1 from public.users u
      join public.farms f on f.owner_user_id = u.id
      where u.id = sarina_export_cases.owner_user_id
        and u.auth_user_id = (select auth.uid())
        and f.id = sarina_export_cases.farm_id
    )
  );

create table if not exists public.sarina_export_case_entries (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.sarina_export_cases(id) on delete cascade,
  owner_user_id uuid not null references public.users(id) on delete cascade,
  created_by uuid not null references public.users(id) on delete restrict,
  entry_type text not null
    check (entry_type in ('requirement','field_research','document','decision','outcome','note','connection')),
  evidence_status text not null default 'unknown'
    check (evidence_status in ('verified','needs_current_review','field_research','experience_recorded','unknown','not_applicable')),
  responsible_party text not null default 'farmer'
    check (responsible_party in ('farmer','specialist','shared','sarina','buyer')),
  title text not null check (char_length(btrim(title)) between 2 and 180),
  details text,
  country_or_market text,
  source_name text,
  source_url text check (source_url is null or source_url ~ '^https://'),
  source_checked_at timestamptz,
  outcome text,
  reusable_experience_review text not null default 'private'
    check (reusable_experience_review in ('private','submitted_for_review','approved_for_reuse','not_reusable')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists sarina_export_case_entries_case_created_idx
  on public.sarina_export_case_entries(case_id, created_at desc);
create index if not exists sarina_export_case_entries_owner_idx
  on public.sarina_export_case_entries(owner_user_id, created_at desc);

alter table public.sarina_export_case_entries enable row level security;
revoke all on public.sarina_export_case_entries from public, anon, authenticated;
grant select, insert, update, delete on public.sarina_export_case_entries to authenticated;
grant all on public.sarina_export_case_entries to service_role;

create policy sarina_export_case_entries_owner_select
  on public.sarina_export_case_entries for select to authenticated
  using (
    exists (
      select 1
      from public.sarina_export_cases c
      join public.users u on u.id = c.owner_user_id
      where c.id = sarina_export_case_entries.case_id
        and c.owner_user_id = sarina_export_case_entries.owner_user_id
        and u.auth_user_id = (select auth.uid())
    )
  );

create policy sarina_export_case_entries_owner_insert
  on public.sarina_export_case_entries for insert to authenticated
  with check (
    created_by = owner_user_id
    and exists (
      select 1
      from public.sarina_export_cases c
      join public.users u on u.id = c.owner_user_id
      where c.id = sarina_export_case_entries.case_id
        and c.owner_user_id = sarina_export_case_entries.owner_user_id
        and u.auth_user_id = (select auth.uid())
    )
  );

create policy sarina_export_case_entries_owner_update
  on public.sarina_export_case_entries for update to authenticated
  using (
    exists (
      select 1
      from public.sarina_export_cases c
      join public.users u on u.id = c.owner_user_id
      where c.id = sarina_export_case_entries.case_id
        and c.owner_user_id = sarina_export_case_entries.owner_user_id
        and u.auth_user_id = (select auth.uid())
    )
  )
  with check (
    created_by = owner_user_id
    and exists (
      select 1
      from public.sarina_export_cases c
      join public.users u on u.id = c.owner_user_id
      where c.id = sarina_export_case_entries.case_id
        and c.owner_user_id = sarina_export_case_entries.owner_user_id
        and u.auth_user_id = (select auth.uid())
    )
  );

create policy sarina_export_case_entries_owner_delete
  on public.sarina_export_case_entries for delete to authenticated
  using (
    exists (
      select 1
      from public.sarina_export_cases c
      join public.users u on u.id = c.owner_user_id
      where c.id = sarina_export_case_entries.case_id
        and c.owner_user_id = sarina_export_case_entries.owner_user_id
        and u.auth_user_id = (select auth.uid())
    )
  );

comment on table public.sarina_export_cases is
  'Farmer-owned export dossier, independent of marketplace listings and optional specialist participation. External participants receive no access until explicit scoped consent and access policies are implemented.';
comment on table public.sarina_export_case_entries is
  'Private export dossier evidence and learning log. Each fact carries an evidence status and source provenance; farm-specific experience is not automatically reusable as general guidance.';
comment on column public.sarina_export_cases.buyer_intro_enabled is
  'Explicit farmer consent to prepare a buyer-facing introduction; does not itself publish private case data or grant buyer access.';
comment on column public.sarina_export_case_entries.reusable_experience_review is
  'Private by default. A farm-specific outcome can be reused as general knowledge only after separate review.';

commit;