-- Admin-controlled report access levels for organizations, companies and specialists.
-- Grants are scoped to approved entities and selected administrative regions.
-- No direct table access is exposed to browser roles; all writes are admin RPCs.

create table if not exists public.sarina_report_access_grants (
  id uuid primary key default gen_random_uuid(),
  principal_type text not null check (principal_type in ('organization','company','specialist')),
  principal_user_id uuid not null references public.users(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete cascade,
  expert_profile_id uuid references public.expert_profiles(id) on delete cascade,
  access_level text not null check (access_level in (
    'none',
    'regional_summary',
    'regional_operations',
    'authorized_referrals',
    'demand_summary',
    'regional_demand',
    'assigned_cases',
    'regional_technical_summary',
    'assigned_cases_and_regional_summary'
  )),
  created_by_user_id uuid not null references public.users(id) on delete restrict,
  updated_by_user_id uuid not null references public.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sarina_report_access_principal_shape check (
    (principal_type = 'specialist' and expert_profile_id is not null and organization_id is null)
    or
    (principal_type in ('organization','company') and organization_id is not null and expert_profile_id is null)
  )
);

create unique index if not exists sarina_report_access_org_unique
  on public.sarina_report_access_grants(organization_id)
  where organization_id is not null;
create unique index if not exists sarina_report_access_expert_unique
  on public.sarina_report_access_grants(expert_profile_id)
  where expert_profile_id is not null;
create index if not exists sarina_report_access_user_idx
  on public.sarina_report_access_grants(principal_user_id, updated_at desc);

create table if not exists public.sarina_report_access_regions (
  grant_id uuid not null references public.sarina_report_access_grants(id) on delete cascade,
  region_id uuid not null references public.agricultural_admin_regions(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (grant_id, region_id)
);
create index if not exists sarina_report_access_regions_region_idx
  on public.sarina_report_access_regions(region_id, grant_id);

create table if not exists public.sarina_report_access_audit (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references public.users(id) on delete restrict,
  target_user_id uuid not null references public.users(id) on delete restrict,
  principal_type text not null check (principal_type in ('organization','company','specialist')),
  organization_id uuid references public.organizations(id) on delete set null,
  expert_profile_id uuid references public.expert_profiles(id) on delete set null,
  before_state jsonb not null default '{}'::jsonb,
  after_state jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists sarina_report_access_audit_target_idx
  on public.sarina_report_access_audit(target_user_id, created_at desc);

alter table public.sarina_report_access_grants enable row level security;
alter table public.sarina_report_access_regions enable row level security;
alter table public.sarina_report_access_audit enable row level security;
revoke all on public.sarina_report_access_grants from public, anon, authenticated;
revoke all on public.sarina_report_access_regions from public, anon, authenticated;
revoke all on public.sarina_report_access_audit from public, anon, authenticated;
grant all on public.sarina_report_access_grants to service_role;
grant all on public.sarina_report_access_regions to service_role;
grant all on public.sarina_report_access_audit to service_role;

create or replace function public.admin_set_sarina_report_access(
  p_principal_type text,
  p_target_user_id uuid,
  p_organization_id uuid,
  p_expert_profile_id uuid,
  p_access_level text,
  p_region_ids uuid[] default '{}'::uuid[]
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
declare
  v_actor_user_id uuid;
  v_country_id uuid;
  v_grant_id uuid;
  v_before jsonb := '{}'::jsonb;
  v_after jsonb;
  v_regions uuid[] := coalesce(p_region_ids, '{}'::uuid[]);
  v_requires_regions boolean := false;
begin
  if auth.uid() is null or not private.is_sarina_admin() then
    raise exception 'Central administrator access required' using errcode = '42501';
  end if;

  select id into v_actor_user_id
  from public.users where auth_user_id = auth.uid() limit 1;
  if v_actor_user_id is null then
    raise exception 'Administrator profile not found' using errcode = 'P0002';
  end if;

  if p_target_user_id is null or not exists (
    select 1 from public.users where id = p_target_user_id
  ) then
    raise exception 'Target user not found' using errcode = 'P0002';
  end if;

  if p_principal_type is null or p_principal_type not in ('organization','company','specialist') then
    raise exception 'Unsupported report access principal type' using errcode = '22023';
  end if;

  if p_access_level is null or p_access_level not in (
    'none','regional_summary','regional_operations','authorized_referrals',
    'demand_summary','regional_demand','assigned_cases',
    'regional_technical_summary','assigned_cases_and_regional_summary'
  ) then
    raise exception 'Unsupported report access level' using errcode = '22023';
  end if;

  if p_principal_type = 'specialist' then
    if p_organization_id is not null or p_expert_profile_id is null then
      raise exception 'Specialist access must target one expert profile' using errcode = '22023';
    end if;
    select ep.country_id into v_country_id
    from public.expert_profiles ep
    where ep.id = p_expert_profile_id
      and ep.user_id = p_target_user_id
      and (p_access_level = 'none' or ep.verification_status = 'verified')
    for update;
    if not found then
      raise exception 'Verified specialist profile not found for target user' using errcode = '42501';
    end if;
    if p_access_level not in ('none','assigned_cases','regional_technical_summary','assigned_cases_and_regional_summary') then
      raise exception 'This report access level is not available to specialists' using errcode = '22023';
    end if;
    v_requires_regions := p_access_level in ('regional_technical_summary','assigned_cases_and_regional_summary');
  else
    if p_expert_profile_id is not null or p_organization_id is null then
      raise exception 'Organization report access must target one organization' using errcode = '22023';
    end if;
    select o.country_id into v_country_id
    from public.organizations o
    join public.organization_members om
      on om.organization_id = o.id
     and om.user_id = p_target_user_id
     and om.status = 'active'
     and om.membership_role = 'owner'
    where o.id = p_organization_id
      and (p_access_level = 'none' or o.status = 'verified')
      and (
        (p_principal_type = 'company' and o.organization_type in ('company','supplier','buyer'))
        or
        (p_principal_type = 'organization' and o.organization_type not in ('company','supplier','buyer'))
      )
    for update of o;
    if not found then
      raise exception 'Verified organization owner not found for target user' using errcode = '42501';
    end if;

    if p_principal_type = 'company' then
      if p_access_level not in ('none','demand_summary','regional_demand') then
        raise exception 'This report access level is not available to companies' using errcode = '22023';
      end if;
      v_requires_regions := p_access_level in ('demand_summary','regional_demand');
    else
      if p_access_level not in ('none','regional_summary','regional_operations','authorized_referrals') then
        raise exception 'This report access level is not available to organizations' using errcode = '22023';
      end if;
      v_requires_regions := p_access_level in ('regional_summary','regional_operations');
    end if;
  end if;

  if v_requires_regions and cardinality(v_regions) = 0 then
    raise exception 'Select at least one region for this report access level' using errcode = '22023';
  end if;
  if not v_requires_regions and cardinality(v_regions) > 0 then
    raise exception 'This report access level does not use regional scope' using errcode = '22023';
  end if;
  if cardinality(v_regions) <> cardinality(array(select distinct x from unnest(v_regions) x)) then
    raise exception 'Duplicate region identifiers are not allowed' using errcode = '22023';
  end if;
  if cardinality(v_regions) > 0 and (
    v_country_id is null
    or exists (
      select 1 from unnest(v_regions) requested(region_id)
      left join public.agricultural_admin_regions r
        on r.id = requested.region_id
       and r.country_id = v_country_id
       and r.is_active = true
      where r.id is null
    )
  ) then
    raise exception 'One or more selected regions are outside the approved entity country or inactive' using errcode = '42501';
  end if;

  if p_principal_type = 'specialist' then
    select g.id,
      jsonb_build_object('access_level',g.access_level,'region_ids',
        coalesce((select jsonb_agg(gr.region_id order by gr.region_id)
          from public.sarina_report_access_regions gr where gr.grant_id=g.id),'[]'::jsonb))
    into v_grant_id,v_before
    from public.sarina_report_access_grants g
    where g.expert_profile_id=p_expert_profile_id
    for update;
  else
    select g.id,
      jsonb_build_object('access_level',g.access_level,'region_ids',
        coalesce((select jsonb_agg(gr.region_id order by gr.region_id)
          from public.sarina_report_access_regions gr where gr.grant_id=g.id),'[]'::jsonb))
    into v_grant_id,v_before
    from public.sarina_report_access_grants g
    where g.organization_id=p_organization_id
    for update;
  end if;

  v_before := coalesce(v_before, '{}'::jsonb);

  if p_principal_type = 'specialist' then
    insert into public.sarina_report_access_grants(
      principal_type,principal_user_id,organization_id,expert_profile_id,access_level,
      created_by_user_id,updated_by_user_id
    ) values (
      p_principal_type,p_target_user_id,null,p_expert_profile_id,p_access_level,
      v_actor_user_id,v_actor_user_id
    )
    on conflict (expert_profile_id) where expert_profile_id is not null
    do update set principal_type=excluded.principal_type,
      principal_user_id=excluded.principal_user_id,access_level=excluded.access_level,
      updated_by_user_id=excluded.updated_by_user_id,updated_at=now()
    returning id into v_grant_id;
  else
    insert into public.sarina_report_access_grants(
      principal_type,principal_user_id,organization_id,expert_profile_id,access_level,
      created_by_user_id,updated_by_user_id
    ) values (
      p_principal_type,p_target_user_id,p_organization_id,null,p_access_level,
      v_actor_user_id,v_actor_user_id
    )
    on conflict (organization_id) where organization_id is not null
    do update set principal_type=excluded.principal_type,
      principal_user_id=excluded.principal_user_id,access_level=excluded.access_level,
      updated_by_user_id=excluded.updated_by_user_id,updated_at=now()
    returning id into v_grant_id;
  end if;

  delete from public.sarina_report_access_regions where grant_id=v_grant_id;
  if cardinality(v_regions) > 0 then
    insert into public.sarina_report_access_regions(grant_id,region_id)
    select v_grant_id,region_id from unnest(v_regions) region_id;
  end if;

  v_after := jsonb_build_object('access_level',p_access_level,'region_ids',to_jsonb(v_regions));
  insert into public.sarina_report_access_audit(
    actor_user_id,target_user_id,principal_type,organization_id,expert_profile_id,before_state,after_state
  ) values (
    v_actor_user_id,p_target_user_id,p_principal_type,p_organization_id,p_expert_profile_id,v_before,v_after
  );

  return jsonb_build_object(
    'success',true,'grant_id',v_grant_id,'principal_type',p_principal_type,
    'access_level',p_access_level,'region_ids',to_jsonb(v_regions)
  );
end;
$function$;

create or replace function public.admin_list_sarina_report_access()
returns table (
  principal_type text,
  principal_user_id uuid,
  organization_id uuid,
  expert_profile_id uuid,
  access_level text,
  region_ids uuid[],
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
begin
  if auth.uid() is null or not private.is_sarina_admin() then
    raise exception 'Central administrator access required' using errcode = '42501';
  end if;
  return query
  select g.principal_type,g.principal_user_id,g.organization_id,g.expert_profile_id,g.access_level,
    coalesce(array_agg(gr.region_id order by gr.region_id) filter (where gr.region_id is not null),'{}'::uuid[]),
    g.updated_at
  from public.sarina_report_access_grants g
  left join public.sarina_report_access_regions gr on gr.grant_id=g.id
  group by g.id
  order by g.updated_at desc;
end;
$function$;

create or replace function public.admin_review_organization_application_with_report_access(
  p_application_id uuid,
  p_status text,
  p_report_access_level text default 'none',
  p_region_ids uuid[] default '{}'::uuid[]
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
declare
  v_application record;
  v_organization_id uuid;
  v_principal_type text;
  v_review jsonb;
  v_access jsonb;
begin
  if auth.uid() is null or not private.is_sarina_admin() then
    raise exception 'Central administrator access required' using errcode = '42501';
  end if;
  select applicant_user_id,organization_type into v_application
  from public.organization_applications where id=p_application_id;
  if not found then raise exception 'Organization application not found' using errcode = 'P0002'; end if;

  v_review := public.admin_review_organization_application(p_application_id,p_status);
  if p_status = 'approved' then
    select o.id into v_organization_id
    from public.organizations o
    where o.metadata @> jsonb_build_object('application_id',p_application_id::text)
    order by o.created_at desc limit 1;
    if v_organization_id is null then
      raise exception 'Approved organization could not be resolved' using errcode = 'P0002';
    end if;
    v_principal_type := case when v_application.organization_type in ('company','supplier','buyer')
      then 'company' else 'organization' end;
    v_access := public.admin_set_sarina_report_access(
      v_principal_type,v_application.applicant_user_id,v_organization_id,null,
      coalesce(p_report_access_level,'none'),coalesce(p_region_ids,'{}'::uuid[])
    );
  end if;
  return coalesce(v_review,'{}'::jsonb) || jsonb_build_object(
    'organization_id',v_organization_id,'report_access',v_access
  );
end;
$function$;

create or replace function public.admin_review_expert_profile_with_report_access(
  p_profile_id uuid,
  p_status text,
  p_report_access_level text default 'none',
  p_region_ids uuid[] default '{}'::uuid[]
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
declare
  v_target_user_id uuid;
  v_access jsonb;
  v_review jsonb;
begin
  if auth.uid() is null or not private.is_sarina_admin() then
    raise exception 'Central administrator access required' using errcode = '42501';
  end if;
  select user_id into v_target_user_id from public.expert_profiles where id=p_profile_id;
  if v_target_user_id is null then raise exception 'Expert profile not found' using errcode = 'P0002'; end if;

  v_review := public.admin_review_expert_profile(p_profile_id,p_status);
  v_access := public.admin_set_sarina_report_access(
    'specialist',v_target_user_id,null,p_profile_id,
    case when p_status='verified' then coalesce(p_report_access_level,'none') else 'none' end,
    case when p_status='verified' then coalesce(p_region_ids,'{}'::uuid[]) else '{}'::uuid[] end
  );
  return coalesce(v_review,'{}'::jsonb) || jsonb_build_object('report_access',v_access);
end;
$function$;

revoke all on function public.admin_set_sarina_report_access(text,uuid,uuid,uuid,text,uuid[]) from public,anon;
revoke all on function public.admin_list_sarina_report_access() from public,anon;
revoke all on function public.admin_review_organization_application_with_report_access(uuid,text,text,uuid[]) from public,anon;
revoke all on function public.admin_review_expert_profile_with_report_access(uuid,text,text,uuid[]) from public,anon;
grant execute on function public.admin_set_sarina_report_access(text,uuid,uuid,uuid,text,uuid[]) to authenticated;
grant execute on function public.admin_list_sarina_report_access() to authenticated;
grant execute on function public.admin_review_organization_application_with_report_access(uuid,text,text,uuid[]) to authenticated;
grant execute on function public.admin_review_expert_profile_with_report_access(uuid,text,text,uuid[]) to authenticated;

comment on table public.sarina_report_access_grants is
  'Central-admin grants that determine which SARINA needs reports an approved organization, company or specialist may receive. Region scope is explicit; grants do not expose farmer identity or raw farm records by themselves.';


-- Canonical SCI report artifacts. Only trusted server-side SCI producers may
-- write report payloads; browser roles can never read or mutate these rows.
create table if not exists public.sarina_need_reports (
  id uuid primary key default gen_random_uuid(),
  recipient_type text not null check (recipient_type in ('organization','company','specialist')),
  recipient_entity_id uuid not null,
  recipient_user_id uuid references public.users(id) on delete cascade,
  report_kind text not null check (report_kind in (
    'regional_summary','regional_operations','authorized_referral',
    'demand_summary','regional_demand','assigned_case','regional_technical_summary'
  )),
  region_id uuid references public.agricultural_admin_regions(id) on delete restrict,
  aggregate_subject_count integer not null default 0 check (aggregate_subject_count >= 0),
  is_aggregated boolean not null default false,
  contains_farmer_identity boolean not null default false,
  contains_raw_farm_records boolean not null default false,
  formally_referred boolean not null default false,
  is_assigned_to_recipient boolean not null default false,
  consent_granted boolean not null default false,
  referral_id uuid references public.institutional_service_requests(id) on delete restrict,
  case_request_id uuid references public.expert_requests(id) on delete cascade,
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  source_refs jsonb not null default '[]'::jsonb check (jsonb_typeof(source_refs) = 'array'),
  is_active boolean not null default true,
  generated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint sarina_need_report_recipient_kind check (
    (recipient_type = 'organization' and report_kind in ('regional_summary','regional_operations','authorized_referral'))
    or (recipient_type = 'company' and report_kind in ('demand_summary','regional_demand'))
    or (recipient_type = 'specialist' and report_kind in ('assigned_case','regional_technical_summary'))
  ),
  constraint sarina_need_report_scope_shape check (
    (report_kind in ('regional_summary','regional_operations','demand_summary','regional_demand','regional_technical_summary') and region_id is not null and case_request_id is null)
    or (report_kind = 'authorized_referral' and referral_id is not null and recipient_user_id is not null and case_request_id is null)
    or (report_kind = 'assigned_case' and case_request_id is not null and recipient_user_id is not null and is_aggregated = false)
  )
);
create index if not exists sarina_need_reports_recipient_idx
  on public.sarina_need_reports(recipient_type, recipient_entity_id, generated_at desc)
  where is_active = true;
create index if not exists sarina_need_reports_region_idx
  on public.sarina_need_reports(region_id, report_kind, generated_at desc)
  where is_active = true;

create table if not exists public.sarina_need_report_deliveries (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.sarina_need_reports(id) on delete cascade,
  recipient_user_id uuid not null references public.users(id) on delete cascade,
  recipient_type text not null check (recipient_type in ('organization','company','specialist')),
  decision text not null check (decision in ('allowed','denied')),
  reason_code text not null,
  created_at timestamptz not null default now()
);
create index if not exists sarina_need_report_deliveries_report_idx
  on public.sarina_need_report_deliveries(report_id, created_at desc);
create index if not exists sarina_need_report_deliveries_recipient_idx
  on public.sarina_need_report_deliveries(recipient_user_id, created_at desc);

alter table public.sarina_need_reports enable row level security;
alter table public.sarina_need_report_deliveries enable row level security;
revoke all on public.sarina_need_reports from public, anon, authenticated;
revoke all on public.sarina_need_report_deliveries from public, anon, authenticated;
grant all on public.sarina_need_reports to service_role;
grant all on public.sarina_need_report_deliveries to service_role;

comment on table public.sarina_need_reports is
  'Canonical server-generated SCI report artifacts. Report payloads are service-role-only and every delivery is re-authorized against the current central-admin grant.';
comment on table public.sarina_need_report_deliveries is
  'Audit trail of allow/deny decisions made by the SARINA report-delivery boundary.';

comment on column public.sarina_need_reports.referral_id is
  'References the actual institutional service request; organization delivery rechecks recipient organization, active request status, and explicit farmer sharing consent.';
