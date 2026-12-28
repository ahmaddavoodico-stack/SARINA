-- Shared, versioned market intelligence distilled from reviewed Manus research.
-- Farmer-specific request context and private reports remain in their existing tables.

begin;

create table if not exists public.sarina_market_intelligence_versions (
  id uuid primary key default gen_random_uuid(),
  product_name text not null check (char_length(btrim(product_name)) between 1 and 160),
  product_key text generated always as (lower(regexp_replace(btrim(product_name), '[[:space:]]+', ' ', 'g'))) stored,
  variety text,
  variety_key text generated always as (lower(regexp_replace(coalesce(btrim(variety), ''), '[[:space:]]+', ' ', 'g'))) stored,
  market_scope text not null check (char_length(btrim(market_scope)) between 1 and 240),
  market_scope_key text generated always as (lower(regexp_replace(btrim(market_scope), '[[:space:]]+', ' ', 'g'))) stored,
  destination_markets text[] not null default '{}',
  summary text not null check (char_length(btrim(summary)) between 2 and 8000),
  findings jsonb not null default '[]'::jsonb check (jsonb_typeof(findings) = 'array'),
  sources jsonb not null default '[]'::jsonb check (jsonb_typeof(sources) = 'array'),
  recommendations jsonb not null default '[]'::jsonb check (jsonb_typeof(recommendations) = 'array'),
  source_draft_id uuid not null unique references public.sarina_manus_market_research_drafts(id) on delete restrict,
  version_no integer not null check (version_no > 0),
  confidence numeric(4,3) not null default 0.650 check (confidence between 0 and 1),
  evidence_checked_at timestamptz not null default now(),
  valid_until date not null,
  status text not null default 'draft' check (status in ('draft','in_review','published','superseded','withdrawn')),
  review_note text not null check (char_length(btrim(review_note)) between 10 and 3000),
  reviewed_by uuid references public.users(id) on delete restrict,
  reviewed_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  check (valid_until >= current_date),
  check (status <> 'published' or (reviewed_by is not null and reviewed_at is not null and published_at is not null)),
  unique (product_key, variety_key, market_scope_key, version_no)
);

create unique index if not exists sarina_market_intelligence_one_published_scope_uidx
  on public.sarina_market_intelligence_versions(product_key, variety_key, market_scope_key)
  where status = 'published';

create index if not exists sarina_market_intelligence_product_freshness_idx
  on public.sarina_market_intelligence_versions(product_key, variety_key, valid_until desc, published_at desc)
  where status = 'published';

alter table public.sarina_manus_market_research_drafts
  add column if not exists shared_knowledge_version_id uuid
    references public.sarina_market_intelligence_versions(id) on delete set null,
  add column if not exists shared_knowledge_published_at timestamptz;

alter table public.sarina_market_intelligence_versions enable row level security;
revoke all on public.sarina_market_intelligence_versions from public, anon, authenticated;
grant select on public.sarina_market_intelligence_versions to authenticated;
grant all on public.sarina_market_intelligence_versions to service_role;

drop policy if exists sarina_market_intelligence_published_read on public.sarina_market_intelligence_versions;
create policy sarina_market_intelligence_published_read
  on public.sarina_market_intelligence_versions
  for select to authenticated
  using (status = 'published' and valid_until >= current_date);

comment on table public.sarina_market_intelligence_versions is
  'Shared, versioned, reviewed market opportunity intelligence. Contains only crop-level public market facts, sources and general guidance; never farmer identity, farm records, private chats, offer quantities or seller contact data.';

create or replace function public.admin_publish_sarina_market_research_knowledge(
  p_draft_id uuid,
  p_product_name text,
  p_variety text,
  p_destination_markets text[] default '{}',
  p_valid_until date default null,
  p_confidence numeric default 0.650,
  p_review_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  draft_row public.sarina_manus_market_research_drafts%rowtype;
  reviewer_id uuid;
  normalized_markets text[];
  product_key_value text;
  variety_key_value text;
  market_scope_key_value text;
  next_version integer;
  version_id uuid;
  validity_date date;
  valid_source_count integer;
begin
  if not public.is_sarina_admin() then
    raise exception 'ADMIN_ACCESS_REQUIRED' using errcode = '42501';
  end if;

  if p_product_name is null or char_length(btrim(p_product_name)) not between 1 and 160 then
    raise exception 'PRODUCT_NAME_REQUIRED' using errcode = '22023';
  end if;
  if p_review_note is null or char_length(btrim(p_review_note)) not between 10 and 3000 then
    raise exception 'REVIEW_NOTE_REQUIRED' using errcode = '22023';
  end if;
  if p_confidence is null or p_confidence < 0 or p_confidence > 1 then
    raise exception 'INVALID_CONFIDENCE' using errcode = '22023';
  end if;

  select * into draft_row
  from public.sarina_manus_market_research_drafts
  where id = p_draft_id
  for update;
  if not found then
    raise exception 'MARKET_RESEARCH_DRAFT_NOT_FOUND' using errcode = 'P0002';
  end if;
  if draft_row.status not in ('pending_review','approved') then
    raise exception 'MARKET_RESEARCH_DRAFT_NOT_REVIEWABLE' using errcode = '22023';
  end if;
  if jsonb_typeof(draft_row.findings) <> 'array' or jsonb_array_length(draft_row.findings) < 1 then
    raise exception 'RESEARCH_FINDINGS_REQUIRED' using errcode = '22023';
  end if;
  select count(*) into valid_source_count
  from jsonb_array_elements(coalesce(draft_row.sources, '[]'::jsonb)) src
  where coalesce(src->>'url','') ~ '^https://[^[:space:]]+$';
  if valid_source_count < 3 then
    raise exception 'THREE_HTTPS_SOURCES_REQUIRED' using errcode = '22023';
  end if;

  select u.id into reviewer_id
  from public.users u
  where u.auth_user_id = auth.uid()
  limit 1;
  if reviewer_id is null then
    raise exception 'SARINA_REVIEWER_PROFILE_REQUIRED' using errcode = '42501';
  end if;

  select coalesce(array_agg(distinct lower(btrim(m)) order by lower(btrim(m))), '{}')
  into normalized_markets
  from unnest(coalesce(p_destination_markets, '{}')) as m
  where length(btrim(m)) between 2 and 80;

  product_key_value := lower(regexp_replace(btrim(p_product_name), '[[:space:]]+', ' ', 'g'));
  variety_key_value := lower(regexp_replace(coalesce(btrim(p_variety), ''), '[[:space:]]+', ' ', 'g'));
  market_scope_key_value := lower(regexp_replace(btrim(draft_row.market_scope), '[[:space:]]+', ' ', 'g'));
  validity_date := coalesce(p_valid_until, current_date + 90);
  if validity_date < current_date or validity_date > current_date + 365 then
    raise exception 'VALIDITY_MUST_BE_WITHIN_365_DAYS' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(
    product_key_value || '|' || variety_key_value || '|' || market_scope_key_value, 0
  ));

  if exists (
    select 1 from public.sarina_market_intelligence_versions
    where source_draft_id = p_draft_id
  ) then
    select id, version_no into version_id, next_version
    from public.sarina_market_intelligence_versions
    where source_draft_id = p_draft_id;
    return jsonb_build_object('ok', true, 'status', 'already_published', 'version_id', version_id, 'version_no', next_version);
  end if;

  update public.sarina_market_intelligence_versions
  set status = 'superseded'
  where product_key = product_key_value
    and variety_key = variety_key_value
    and market_scope_key = market_scope_key_value
    and status = 'published';

  select coalesce(max(version_no), 0) + 1 into next_version
  from public.sarina_market_intelligence_versions
  where product_key = product_key_value
    and variety_key = variety_key_value
    and market_scope_key = market_scope_key_value;

  insert into public.sarina_market_intelligence_versions (
    product_name, variety, market_scope, destination_markets, summary,
    findings, sources, recommendations, source_draft_id, version_no,
    confidence, evidence_checked_at, valid_until, status, review_note,
    reviewed_by, reviewed_at, published_at
  ) values (
    btrim(p_product_name), nullif(btrim(coalesce(p_variety,'')), ''),
    draft_row.market_scope, normalized_markets, draft_row.summary,
    draft_row.findings, draft_row.sources, draft_row.recommendations,
    p_draft_id, next_version, p_confidence, now(), validity_date, 'published',
    btrim(p_review_note), reviewer_id, now(), now()
  )
  returning id into version_id;

  update public.sarina_manus_market_research_drafts
  set shared_knowledge_version_id = version_id,
      shared_knowledge_published_at = now()
  where id = p_draft_id;

  return jsonb_build_object(
    'ok', true, 'status', 'published', 'version_id', version_id,
    'version_no', next_version, 'valid_until', validity_date,
    'destination_markets', to_jsonb(normalized_markets)
  );
end;
$$;

revoke all on function public.admin_publish_sarina_market_research_knowledge(uuid,text,text,text[],date,numeric,text)
  from public, anon;
grant execute on function public.admin_publish_sarina_market_research_knowledge(uuid,text,text,text[],date,numeric,text)
  to authenticated;

commit;
