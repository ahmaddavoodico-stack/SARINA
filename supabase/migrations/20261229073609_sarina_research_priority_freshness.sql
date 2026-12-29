-- Add freshness and reviewed-priority signals to the aggregated shared research queue.
alter table public.sarina_manus_shared_research_topics
  add column if not exists priority_boost numeric(8,2) not null default 0
    check (priority_boost between 0 and 100),
  add column if not exists priority_reason text;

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
  v_topic_inserted integer := 0;
  v_link_inserted integer := 0;
  v_freshness_bonus numeric(8,2) := 0;
begin
  if coalesce(auth.jwt() ->> 'role','') <> 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED' using errcode = '42501';
  end if;
  if p_topic_key is null or char_length(p_topic_key) <> 64
     or p_product_name is null or char_length(btrim(p_product_name)) not between 1 and 160
     or p_request_id is null then
    raise exception 'INVALID_SHARED_RESEARCH_TOPIC' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.sarina_market_intelligence_versions v
    where v.product_key = lower(regexp_replace(btrim(p_product_name), '[[:space:]]+', ' ', 'g'))
      and v.variety_key = lower(regexp_replace(coalesce(btrim(p_variety), ''), '[[:space:]]+', ' ', 'g'))
      and v.status = 'published' and v.valid_until >= current_date
  ) then
    v_freshness_bonus := 30;
  end if;

  insert into public.sarina_manus_shared_research_topics(
    topic_key, product_name, variety, target_markets, status,
    request_count, priority_score, first_requested_at, last_requested_at, updated_at
  ) values (
    p_topic_key, btrim(p_product_name), nullif(btrim(coalesce(p_variety,'')), ''),
    coalesce(p_target_markets,'{}'), 'queued', 1, 10 + v_freshness_bonus, now(), now(), now()
  ) on conflict(topic_key) do nothing;
  get diagnostics v_topic_inserted = row_count;

  insert into public.sarina_manus_shared_research_topic_requests(topic_key, request_id)
  values (p_topic_key, p_request_id)
  on conflict do nothing;
  get diagnostics v_link_inserted = row_count;

  if v_link_inserted > 0 and v_topic_inserted = 0 then
    update public.sarina_manus_shared_research_topics t
    set request_count = t.request_count + 1,
        target_markets = (
          select coalesce(array_agg(distinct m order by m), '{}')
          from unnest(t.target_markets || coalesce(p_target_markets,'{}')) m
        ),
        status = case when t.status = 'failed' then 'queued' else t.status end,
        priority_score = (t.request_count + 1) * 10 + v_freshness_bonus
          + least(30, greatest(0, extract(epoch from (now() - t.last_requested_at)) / 86400))
          + t.priority_boost,
        last_requested_at = now(),
        updated_at = now()
    where t.topic_key = p_topic_key;
  elsif v_link_inserted = 0 then
    update public.sarina_manus_shared_research_topics
    set status = 'queued',
        priority_score = request_count * 10 + v_freshness_bonus
          + least(30, greatest(0, extract(epoch from (now() - last_requested_at)) / 86400))
          + priority_boost,
        updated_at = now()
    where topic_key = p_topic_key and status = 'failed';
  end if;

  update public.sarina_manus_market_research_requests
  set shared_topic_key = p_topic_key, updated_at = now()
  where id = p_request_id;

  select * into v_topic from public.sarina_manus_shared_research_topics where topic_key = p_topic_key;
  return jsonb_build_object(
    'ok', true, 'topic_key', v_topic.topic_key, 'status', v_topic.status,
    'request_count', v_topic.request_count, 'priority_score', v_topic.priority_score,
    'freshness_bonus', v_freshness_bonus
  );
end;
$function$;
