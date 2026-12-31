begin;

-- Commercial service providers are independent of institutional organizations.
create table if not exists public.service_providers (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.users(id) on delete restrict,
  legal_name text not null check (char_length(btrim(legal_name)) between 2 and 220),
  display_name text not null check (char_length(btrim(display_name)) between 2 and 180),
  registration_number text,
  country_code text,
  region text,
  city text,
  address text,
  contact_email text,
  contact_phone text,
  website_url text,
  description text,
  verification_status text not null default 'pending'
    check (verification_status in ('pending','verified','rejected','suspended')),
  status text not null default 'active'
    check (status in ('active','paused','closed')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists service_providers_owner_idx
  on public.service_providers(owner_user_id);
create index if not exists service_providers_directory_idx
  on public.service_providers(verification_status,status,country_code);

create table if not exists public.service_provider_services (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.service_providers(id) on delete cascade,
  service_category text not null
    check (service_category in ('packaging','logistics','insurance','cold_storage','processing','other')),
  title text not null check (char_length(btrim(title)) between 2 and 180),
  description text,
  service_regions text[] not null default '{}'::text[],
  service_details jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(provider_id,service_category,title)
);
create index if not exists service_provider_services_category_idx
  on public.service_provider_services(service_category,is_active);

-- Each request contains only operational data required to quote; no buyer identity or private budget.
create table if not exists public.service_provider_quote_requests (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.service_providers(id) on delete restrict,
  export_inquiry_id uuid not null references public.marketplace_export_inquiries(id) on delete cascade,
  service_category text not null check (service_category in ('packaging','logistics')),
  request_payload jsonb not null default '{}'::jsonb,
  status text not null default 'open' check (status in ('open','closed','cancelled')),
  response_due_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(provider_id,export_inquiry_id,service_category),
  unique(id,provider_id)
);
create index if not exists service_provider_quote_requests_provider_idx
  on public.service_provider_quote_requests(provider_id,status,created_at desc);

create table if not exists public.service_provider_quotes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null,
  provider_id uuid not null,
  total_amount numeric(18,4) not null check (total_amount >= 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  estimated_lead_days integer check (estimated_lead_days is null or estimated_lead_days >= 0),
  capacity_quantity numeric(18,4) check (capacity_quantity is null or capacity_quantity >= 0),
  capacity_unit text,
  valid_until timestamptz not null,
  terms text,
  status text not null default 'submitted'
    check (status in ('submitted','withdrawn','selected','rejected','expired')),
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint service_provider_quotes_request_provider_fkey
    foreign key(request_id,provider_id)
    references public.service_provider_quote_requests(id,provider_id)
    on delete cascade,
  unique(request_id,provider_id)
);
create index if not exists service_provider_quotes_request_idx
  on public.service_provider_quotes(request_id,status,submitted_at desc);

-- Quality is earned from completed, verified work; self-asserted ratings are not accepted.
create table if not exists public.service_provider_performance_events (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.service_providers(id) on delete cascade,
  export_inquiry_id uuid references public.marketplace_export_inquiries(id) on delete set null,
  event_type text not null check (event_type in ('completed','late','quality_issue','damage','dispute','verified_review')),
  rating smallint check (rating between 1 and 5),
  evidence jsonb not null default '{}'::jsonb,
  verification_status text not null default 'pending'
    check (verification_status in ('pending','verified','rejected')),
  recorded_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists service_provider_performance_summary_idx
  on public.service_provider_performance_events(provider_id,verification_status,event_type);

alter table public.service_providers enable row level security;
alter table public.service_provider_services enable row level security;
alter table public.service_provider_quote_requests enable row level security;
alter table public.service_provider_quotes enable row level security;
alter table public.service_provider_performance_events enable row level security;

revoke all on public.service_providers, public.service_provider_services,
  public.service_provider_quote_requests, public.service_provider_quotes,
  public.service_provider_performance_events from anon, authenticated;

grant select, insert on public.service_providers to authenticated;
grant update(display_name,legal_name,registration_number,country_code,region,city,address,
  contact_email,contact_phone,website_url,description,metadata,status) on public.service_providers to authenticated;
grant select, insert, update on public.service_provider_services to authenticated;
grant select on public.service_provider_quote_requests to authenticated;
grant select, insert, update on public.service_provider_quotes to authenticated;
grant select on public.service_provider_performance_events to authenticated;

create policy service_providers_owner_read
  on public.service_providers for select to authenticated
  using (owner_user_id = (select public.current_sarina_user_id()));
create policy service_providers_verified_directory
  on public.service_providers for select to authenticated
  using (verification_status = 'verified' and status = 'active');
create policy service_providers_owner_insert
  on public.service_providers for insert to authenticated
  with check (
    owner_user_id = (select public.current_sarina_user_id())
    and verification_status = 'pending'
  );
create policy service_providers_owner_update
  on public.service_providers for update to authenticated
  using (owner_user_id = (select public.current_sarina_user_id()))
  with check (
    owner_user_id = (select public.current_sarina_user_id())
    and verification_status = 'pending'
  );

create policy service_provider_services_owner_read
  on public.service_provider_services for select to authenticated
  using (exists (
    select 1 from public.service_providers p
    where p.id = provider_id and p.owner_user_id = (select public.current_sarina_user_id())
  ));
create policy service_provider_services_directory_read
  on public.service_provider_services for select to authenticated
  using (is_active and exists (
    select 1 from public.service_providers p
    where p.id = provider_id and p.verification_status = 'verified' and p.status = 'active'
  ));
create policy service_provider_services_owner_insert
  on public.service_provider_services for insert to authenticated
  with check (exists (
    select 1 from public.service_providers p
    where p.id = provider_id and p.owner_user_id = (select public.current_sarina_user_id())
      and p.verification_status = 'pending'
  ));
create policy service_provider_services_owner_update
  on public.service_provider_services for update to authenticated
  using (exists (
    select 1 from public.service_providers p
    where p.id = provider_id and p.owner_user_id = (select public.current_sarina_user_id())
  ))
  with check (exists (
    select 1 from public.service_providers p
    where p.id = provider_id and p.owner_user_id = (select public.current_sarina_user_id())
  ));

create policy service_provider_quote_requests_assigned_read
  on public.service_provider_quote_requests for select to authenticated
  using (exists (
    select 1 from public.service_providers p
    where p.id = provider_id and p.owner_user_id = (select public.current_sarina_user_id())
  ));

create policy service_provider_quotes_owner_read
  on public.service_provider_quotes for select to authenticated
  using (exists (
    select 1 from public.service_providers p
    where p.id = provider_id and p.owner_user_id = (select public.current_sarina_user_id())
  ));
create policy service_provider_quotes_owner_insert
  on public.service_provider_quotes for insert to authenticated
  with check (
    status = 'submitted'
    and exists (
      select 1
      from public.service_providers p
      join public.service_provider_quote_requests r on r.provider_id = p.id
      where p.id = provider_id
        and p.owner_user_id = (select public.current_sarina_user_id())
        and r.id = request_id
        and r.status = 'open'
    )
  );
create policy service_provider_quotes_owner_update
  on public.service_provider_quotes for update to authenticated
  using (exists (
    select 1 from public.service_providers p
    where p.id = provider_id and p.owner_user_id = (select public.current_sarina_user_id())
  ))
  with check (
    status in ('submitted','withdrawn')
    and exists (
      select 1 from public.service_providers p
      where p.id = provider_id and p.owner_user_id = (select public.current_sarina_user_id())
    )
  );

create policy service_provider_performance_owner_read
  on public.service_provider_performance_events for select to authenticated
  using (exists (
    select 1 from public.service_providers p
    where p.id = provider_id and p.owner_user_id = (select public.current_sarina_user_id())
  ));

comment on table public.service_providers is
  'Independent commercial service providers; intentionally not linked to organizations or organization_members.';
comment on table public.service_provider_quote_requests is
  'SARINA-issued provider quote requests with buyer identity and private buyer budgets excluded from request_payload.';
comment on table public.service_provider_performance_events is
  'Verified operational evidence for future provider quality scoring; pending events do not affect scores.';

commit;