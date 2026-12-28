-- 20261228205423_sarina_export_case_source_connections.sql

-- Preserve the existing crop-level Manus privacy boundary: connect research to a case
-- through a separate owner-only relation instead of exposing farm identity to Manus.
create table if not exists public.sarina_export_case_research_links (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.sarina_export_cases(id) on delete cascade,
  owner_user_id uuid not null references public.users(id) on delete cascade,
  research_request_id uuid not null references public.sarina_manus_market_research_requests(id) on delete cascade,
  linked_by uuid not null references public.users(id),
  created_at timestamptz not null default now(),
  constraint sarina_export_case_research_links_case_request_key unique (case_id, research_request_id)
);

create index if not exists sarina_export_case_research_links_owner_case_idx
  on public.sarina_export_case_research_links(owner_user_id, case_id, created_at desc);

alter table public.sarina_export_case_research_links enable row level security;
drop policy if exists sarina_export_case_research_links_owner_select on public.sarina_export_case_research_links;
create policy sarina_export_case_research_links_owner_select
  on public.sarina_export_case_research_links
  for select to authenticated
  using (
    exists (
      select 1 from public.sarina_export_cases c
      where c.id = case_id
        and c.owner_user_id = public.current_sarina_user_id()
        and c.owner_user_id = owner_user_id
    )
  );
revoke all on public.sarina_export_case_research_links from public, anon, authenticated;
grant select on public.sarina_export_case_research_links to authenticated;
grant all on public.sarina_export_case_research_links to service_role;

create or replace function public.sarina_list_export_case_research(p_case_id uuid)
returns table (
  research_request_id uuid, product_name text, variety text, target_markets text[],
  request_status text, external_task_url text, request_created_at timestamptz,
  report_draft_id uuid, report_title text, report_summary text,
  report_findings jsonb, report_sources jsonb, report_recommendations jsonb, linked boolean
)
language sql stable security definer set search_path = ''
as $function$
  select r.id, r.product_name, r.variety, r.target_markets, r.status, r.external_task_url,
    r.created_at, d.id, d.title, d.summary, d.findings, d.sources, d.recommendations,
    exists (select 1 from public.sarina_export_case_research_links l
      where l.case_id = c.id and l.research_request_id = r.id)
  from public.sarina_export_cases c
  join public.sarina_manus_market_research_requests r
    on r.owner_user_id = c.owner_user_id
   and lower(trim(r.product_name)) = lower(trim(c.product_name))
  left join public.sarina_manus_market_research_drafts d on d.id = r.report_draft_id
  where c.id = p_case_id and c.owner_user_id = public.current_sarina_user_id()
  order by r.created_at desc limit 30;
$function$;

create or replace function public.sarina_link_export_case_research(p_case_id uuid, p_research_request_id uuid)
returns uuid language plpgsql security definer set search_path = ''
as $function$
declare v_owner uuid; v_link_id uuid;
begin
  v_owner := public.current_sarina_user_id();
  if v_owner is null then raise exception 'AUTH_REQUIRED'; end if;
  if not exists (select 1 from public.sarina_export_cases c where c.id = p_case_id and c.owner_user_id = v_owner)
    then raise exception 'EXPORT_CASE_NOT_OWNED'; end if;
  if not exists (
    select 1 from public.sarina_export_cases c
    join public.sarina_manus_market_research_requests r on r.owner_user_id = c.owner_user_id
      and lower(trim(r.product_name)) = lower(trim(c.product_name))
    where c.id = p_case_id and r.id = p_research_request_id and r.report_draft_id is not null
  ) then raise exception 'RESEARCH_REPORT_NOT_AVAILABLE_FOR_CASE'; end if;
  insert into public.sarina_export_case_research_links (case_id, owner_user_id, research_request_id, linked_by)
  values (p_case_id, v_owner, p_research_request_id, v_owner)
  on conflict (case_id, research_request_id) do update set linked_by = excluded.linked_by
  returning id into v_link_id;
  return v_link_id;
end;
$function$;

create table if not exists public.sarina_export_case_buyer_matches (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.sarina_export_cases(id) on delete cascade,
  owner_user_id uuid not null references public.users(id) on delete cascade,
  buyer_requirement_id uuid not null references public.marketplace_buyer_requirements(id) on delete cascade,
  buyer_user_id uuid not null references public.users(id),
  match_status text not null default 'candidate',
  created_by uuid not null references public.users(id),
  farmer_approved_at timestamptz, buyer_approved_at timestamptz, revoked_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint sarina_export_case_buyer_matches_status_check
    check (match_status in ('candidate','farmer_approved','buyer_approved','connected','declined','revoked')),
  constraint sarina_export_case_buyer_matches_case_requirement_key unique (case_id, buyer_requirement_id)
);

create index if not exists sarina_export_case_buyer_matches_owner_case_idx
  on public.sarina_export_case_buyer_matches(owner_user_id, case_id, created_at desc);
alter table public.sarina_export_case_buyer_matches enable row level security;
drop policy if exists sarina_export_case_buyer_matches_owner_select on public.sarina_export_case_buyer_matches;
create policy sarina_export_case_buyer_matches_owner_select
  on public.sarina_export_case_buyer_matches for select to authenticated
  using (exists (select 1 from public.sarina_export_cases c
    where c.id = case_id and c.owner_user_id = public.current_sarina_user_id()
      and c.owner_user_id = owner_user_id));
revoke all on public.sarina_export_case_buyer_matches from public, anon, authenticated;
grant select on public.sarina_export_case_buyer_matches to authenticated;
grant all on public.sarina_export_case_buyer_matches to service_role;

create or replace function public.sarina_list_export_case_buyer_candidates(p_case_id uuid)
returns table (
  buyer_requirement_id uuid, buyer_label text, buyer_type text, country text, region text, city text,
  crop_name text, variety_label text, target_quantity numeric, unit_label text, needed_by date,
  quality_requirements text, packaging_requirements text, certifications text[],
  logistics_requirements text, already_linked boolean
)
language sql stable security definer set search_path = ''
as $function$
  select br.id, br.buyer_label, br.buyer_type, br.country, br.region, br.city,
    br.crop_name, br.variety_label, br.target_quantity, br.unit_label, br.needed_by,
    br.quality_requirements, br.packaging_requirements, br.certifications, br.logistics_requirements,
    exists (select 1 from public.sarina_export_case_buyer_matches m
      where m.case_id = c.id and m.buyer_requirement_id = br.id)
  from public.sarina_export_cases c
  join public.marketplace_buyer_requirements br
    on br.status = 'open'
   and lower(trim(br.crop_name)) = lower(trim(c.product_name))
   and (br.variety_label is null or c.variety is null or lower(trim(br.variety_label)) = lower(trim(c.variety)))
   and br.country is not null
   and exists (select 1 from unnest(c.destination_markets) as dest(market)
     where lower(trim(dest.market)) = lower(trim(br.country)))
  where c.id = p_case_id and c.owner_user_id = public.current_sarina_user_id()
  order by br.created_at desc limit 30;
$function$;

create or replace function public.sarina_link_export_case_buyer_candidate(p_case_id uuid, p_buyer_requirement_id uuid)
returns uuid language plpgsql security definer set search_path = ''
as $function$
declare v_owner uuid; v_buyer uuid; v_match_id uuid;
begin
  v_owner := public.current_sarina_user_id();
  if v_owner is null then raise exception 'AUTH_REQUIRED'; end if;
  if not exists (select 1 from public.sarina_export_cases c where c.id = p_case_id and c.owner_user_id = v_owner)
    then raise exception 'EXPORT_CASE_NOT_OWNED'; end if;
  select br.buyer_user_id into v_buyer
  from public.sarina_export_cases c
  join public.marketplace_buyer_requirements br on br.id = p_buyer_requirement_id
    and br.status = 'open'
    and lower(trim(br.crop_name)) = lower(trim(c.product_name))
    and (br.variety_label is null or c.variety is null or lower(trim(br.variety_label)) = lower(trim(c.variety)))
    and br.country is not null
    and exists (select 1 from unnest(c.destination_markets) as dest(market)
      where lower(trim(dest.market)) = lower(trim(br.country)))
  where c.id = p_case_id and c.owner_user_id = v_owner;
  if not found then raise exception 'BUYER_REQUIREMENT_NOT_A_MATCH'; end if;
  insert into public.sarina_export_case_buyer_matches
    (case_id, owner_user_id, buyer_requirement_id, buyer_user_id, created_by)
  values (p_case_id, v_owner, p_buyer_requirement_id, v_buyer, v_owner)
  on conflict (case_id, buyer_requirement_id) do update set updated_at = now()
  returning id into v_match_id;
  return v_match_id;
end;
$function$;

alter table public.expert_requests
  add column if not exists export_case_id uuid references public.sarina_export_cases(id) on delete set null;
update public.expert_requests
set export_case_id = (referral_context ->> 'export_case_id')::uuid
where referral_context ->> 'source' = 'export_case'
  and referral_context ? 'export_case_id' and export_case_id is null
  and (referral_context ->> 'export_case_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
create index if not exists expert_requests_export_case_id_idx
  on public.expert_requests(export_case_id, created_at desc) where export_case_id is not null;

create or replace function public.set_expert_request_export_case_link()
returns trigger language plpgsql set search_path = ''
as $function$
declare v_case_id uuid; v_case_owner uuid; v_case_farm uuid;
begin
  if new.referral_context ->> 'source' = 'export_case' then
    if coalesce(new.referral_context ->> 'export_case_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then raise exception 'EXPORT_CASE_REFERENCE_REQUIRED'; end if;
    v_case_id := (new.referral_context ->> 'export_case_id')::uuid;
    if new.export_case_id is not null and new.export_case_id <> v_case_id
      then raise exception 'EXPORT_CASE_REFERENCE_MISMATCH'; end if;
    select c.owner_user_id, c.farm_id into v_case_owner, v_case_farm
    from public.sarina_export_cases c where c.id = v_case_id;
    if not found or v_case_owner <> new.requester_user_id or v_case_farm <> new.farm_id
      then raise exception 'EXPORT_CASE_OWNERSHIP_MISMATCH'; end if;
    new.export_case_id := v_case_id;
  elsif new.export_case_id is not null then
    raise exception 'EXPORT_CASE_REFERENCE_SOURCE_REQUIRED';
  end if;
  return new;
end;
$function$;

drop trigger if exists expert_request_export_case_link_guard on public.expert_requests;
create trigger expert_request_export_case_link_guard
before insert or update of referral_context, export_case_id, requester_user_id, farm_id
on public.expert_requests for each row execute function public.set_expert_request_export_case_link();

revoke all on function public.sarina_list_export_case_research(uuid) from public, anon;
revoke all on function public.sarina_link_export_case_research(uuid,uuid) from public, anon;
revoke all on function public.sarina_list_export_case_buyer_candidates(uuid) from public, anon;
revoke all on function public.sarina_link_export_case_buyer_candidate(uuid,uuid) from public, anon;
grant execute on function public.sarina_list_export_case_research(uuid) to authenticated;
grant execute on function public.sarina_link_export_case_research(uuid,uuid) to authenticated;
grant execute on function public.sarina_list_export_case_buyer_candidates(uuid) to authenticated;
grant execute on function public.sarina_link_export_case_buyer_candidate(uuid,uuid) to authenticated;

comment on table public.sarina_export_case_research_links is
  'Owner-only links between a farm export case and crop-level Manus research. The research request itself remains farm-identity-minimized and private to service role.';
comment on table public.sarina_export_case_buyer_matches is
  'Private farmer-side candidate matches to open buyer requirements. Candidate linking does not disclose farm data, reveal buyer contact details, or establish a confirmed buyer relationship.';
comment on column public.expert_requests.export_case_id is
  'Relational export-case reference populated from the existing scoped export_case referral context; specialist access remains governed by invitation acceptance and consent_scope.';
