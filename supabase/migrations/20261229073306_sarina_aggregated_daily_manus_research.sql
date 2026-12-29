-- Global aggregation and daily Manus mission cap for shared public research.
begin;

create table if not exists public.sarina_manus_shared_research_topics (
  topic_key text primary key check (char_length(topic_key) = 64),
  product_name text not null check (char_length(btrim(product_name)) between 1 and 160),
  variety text,
  target_markets text[] not null default '{}',
  status text not null default 'queued'
    check (status in ('queued','dispatching','dispatched','report_received','published','failed')),
  request_count integer not null default 1 check (request_count > 0),
  priority_score numeric(12,2) not null default 10,
  first_requested_at timestamptz not null default now(),
  last_requested_at timestamptz not null default now(),
  dispatched_at timestamptz,
  external_task_id text unique,
  report_draft_id uuid references public.sarina_manus_market_research_drafts(id) on delete set null,
  updated_at timestamptz not null default now()
);
create index if not exists sarina_manus_shared_research_queue_idx
  on public.sarina_manus_shared_research_topics(priority_score desc, last_requested_at desc)
  where status = 'queued';

create table if not exists public.sarina_manus_shared_research_topic_requests (
  topic_key text not null references public.sarina_manus_shared_research_topics(topic_key) on delete cascade,
  request_id uuid not null references public.sarina_manus_market_research_requests(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(topic_key, request_id)
);

create table if not exists public.sarina_manus_daily_research_dispatches (
  dispatch_date date not null default (now() at time zone 'UTC')::date,
  topic_key text not null references public.sarina_manus_shared_research_topics(topic_key) on delete restrict,
  reserved_at timestamptz not null default now(),
  external_task_id text,
  status text not null default 'reserved' check (status in ('reserved','dispatched','failed')),
  primary key(dispatch_date, topic_key),
  unique(dispatch_date, external_task_id)
);

alter table public.sarina_manus_shared_research_topics enable row level security;
alter table public.sarina_manus_shared_research_topic_requests enable row level security;
alter table public.sarina_manus_daily_research_dispatches enable row level security;
revoke all on public.sarina_manus_shared_research_topics,
  public.sarina_manus_shared_research_topic_requests,
  public.sarina_manus_daily_research_dispatches from public, anon, authenticated;
grant select, insert, update, delete on public.sarina_manus_shared_research_topics,
  public.sarina_manus_shared_research_topic_requests,
  public.sarina_manus_daily_research_dispatches to service_role;

alter table public.sarina_manus_market_research_requests
  add column if not exists shared_topic_key text
  references public.sarina_manus_shared_research_topics(topic_key) on delete set null;
create index if not exists sarina_manus_market_research_shared_topic_idx
  on public.sarina_manus_market_research_requests(shared_topic_key)
  where shared_topic_key is not null;

create or replace function public.sarina_enqueue_shared_research_topic(
  p_topic_key text,
  p_product_name text,
  p_variety text,
  p_target_markets text[],
  p_request_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_topic public.sarina_manus_shared_research_topics%rowtype;
begin
  if coalesce(auth.jwt() ->> 'role','') <> 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED' using errcode = '42501';
  end if;
  if p_topic_key is null or char_length(p_topic_key) <> 64
     or p_product_name is null or char_length(btrim(p_product_name)) not between 1 and 160
     or p_request_id is null then
    raise exception 'INVALID_SHARED_RESEARCH_TOPIC' using errcode = '22023';
  end if;

  insert into public.sarina_manus_shared_research_topics(
    topic_key, product_name, variety, target_markets, status,
    request_count, priority_score, first_requested_at, last_requested_at, updated_at
  ) values (
    p_topic_key, btrim(p_product_name), nullif(btrim(coalesce(p_variety,'')), ''),
    coalesce(p_target_markets,'{}'), 'queued', 1, 10, now(), now(), now()
  )
  on conflict(topic_key) do update set
    request_count = public.sarina_manus_shared_research_topics.request_count + 1,
    target_markets = (
      select coalesce(array_agg(distinct m order by m), '{}')
      from unnest(public.sarina_manus_shared_research_topics.target_markets || excluded.target_markets) m
    ),
    priority_score = (public.sarina_manus_shared_research_topics.request_count + 1) * 10
      + least(30, greatest(0, extract(epoch from (now() - public.sarina_manus_shared_research_topics.last_requested_at)) / 86400)),
    last_requested_at = now(),
    updated_at = now()
  returning * into v_topic;

  insert into public.sarina_manus_shared_research_topic_requests(topic_key, request_id)
  values (p_topic_key, p_request_id)
  on conflict do nothing;

  update public.sarina_manus_market_research_requests
  set shared_topic_key = p_topic_key, updated_at = now()
  where id = p_request_id;

  return jsonb_build_object(
    'ok', true, 'topic_key', v_topic.topic_key, 'status', v_topic.status,
    'request_count', v_topic.request_count, 'priority_score', v_topic.priority_score
  );
end;
$function$;

create or replace function public.sarina_claim_daily_shared_research_slot(p_topic_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_today date := (now() at time zone 'UTC')::date;
  v_count integer;
  v_best_key text;
  v_topic public.sarina_manus_shared_research_topics%rowtype;
begin
  if coalesce(auth.jwt() ->> 'role','') <> 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('sarina-manus-daily-shared-research-' || v_today::text, 0));

  select status into v_topic.status
  from public.sarina_manus_shared_research_topics
  where topic_key = p_topic_key;
  if not found then return jsonb_build_object('ok', false, 'reason', 'TOPIC_NOT_FOUND'); end if;
  if v_topic.status in ('dispatching','dispatched','report_received','published') then
    return jsonb_build_object('ok', false, 'reason', 'TOPIC_ALREADY_ACTIVE', 'status', v_topic.status);
  end if;

  select count(*) into v_count
  from public.sarina_manus_daily_research_dispatches
  where dispatch_date = v_today;
  if v_count >= 2 then
    return jsonb_build_object('ok', false, 'reason', 'DAILY_LIMIT_REACHED', 'daily_limit', 2);
  end if;

  select topic_key into v_best_key
  from public.sarina_manus_shared_research_topics
  where status = 'queued'
  order by priority_score desc, request_count desc, last_requested_at desc
  limit 1
  for update skip locked;
  if v_best_key is distinct from p_topic_key then
    return jsonb_build_object('ok', false, 'reason', 'HIGHER_PRIORITY_TOPIC_QUEUED');
  end if;

  insert into public.sarina_manus_daily_research_dispatches(dispatch_date, topic_key, status)
  values (v_today, p_topic_key, 'reserved')
  on conflict do nothing;
  if not found then return jsonb_build_object('ok', false, 'reason', 'DAILY_TOPIC_ALREADY_RESERVED'); end if;

  update public.sarina_manus_shared_research_topics
  set status = 'dispatching', updated_at = now()
  where topic_key = p_topic_key;

  return jsonb_build_object('ok', true, 'claimed', true, 'dispatch_date', v_today, 'daily_limit', 2);
end;
$function$;

revoke all on function public.sarina_enqueue_shared_research_topic(text,text,text,text[],uuid) from public, anon, authenticated;
revoke all on function public.sarina_claim_daily_shared_research_slot(text) from public, anon, authenticated;
grant execute on function public.sarina_enqueue_shared_research_topic(text,text,text,text[],uuid) to service_role;
grant execute on function public.sarina_claim_daily_shared_research_slot(text) to service_role;

comment on table public.sarina_manus_shared_research_topics is
  'Global public crop/market research topics aggregated across farmer requests. Contains no farmer identity or farm-specific data.';
comment on table public.sarina_manus_daily_research_dispatches is
  'UTC daily guard enforcing at most two shared Manus research mission reservations per day.';
comment on column public.sarina_manus_shared_research_topics.priority_score is
  'Queue priority combines aggregated request volume and waiting age; urgent regulatory events may be added as a reviewed priority signal in a later iteration.';

commit;
