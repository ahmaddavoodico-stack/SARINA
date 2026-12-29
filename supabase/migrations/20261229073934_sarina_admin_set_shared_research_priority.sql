create or replace function public.sarina_admin_set_shared_research_priority(
  p_topic_key text,
  p_priority_boost numeric,
  p_priority_reason text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_topic public.sarina_manus_shared_research_topics%rowtype;
  v_freshness_bonus numeric(8,2) := 0;
begin
  if not public.is_sarina_admin() then
    raise exception 'ADMIN_ACCESS_REQUIRED' using errcode = '42501';
  end if;
  if p_topic_key is null or char_length(p_topic_key) <> 64
     or p_priority_boost is null or p_priority_boost < 0 or p_priority_boost > 100
     or p_priority_reason is null or char_length(btrim(p_priority_reason)) not between 10 and 500 then
    raise exception 'INVALID_RESEARCH_PRIORITY' using errcode = '22023';
  end if;

  select * into v_topic
  from public.sarina_manus_shared_research_topics
  where topic_key = p_topic_key
  for update;
  if not found then raise exception 'RESEARCH_TOPIC_NOT_FOUND' using errcode = 'P0002'; end if;

  if not exists (
    select 1 from public.sarina_market_intelligence_versions v
    where v.product_key = lower(regexp_replace(btrim(v_topic.product_name), '[[:space:]]+', ' ', 'g'))
      and v.variety_key = lower(regexp_replace(coalesce(btrim(v_topic.variety), ''), '[[:space:]]+', ' ', 'g'))
      and v.status = 'published' and v.valid_until >= current_date
  ) then
    v_freshness_bonus := 30;
  end if;

  update public.sarina_manus_shared_research_topics
  set priority_boost = p_priority_boost,
      priority_reason = btrim(p_priority_reason),
      priority_score = request_count * 10 + v_freshness_bonus + p_priority_boost
        + least(30, greatest(0, extract(epoch from (now() - last_requested_at)) / 86400)),
      updated_at = now()
  where topic_key = p_topic_key
  returning * into v_topic;

  return jsonb_build_object(
    'ok', true, 'topic_key', v_topic.topic_key,
    'priority_boost', v_topic.priority_boost,
    'priority_score', v_topic.priority_score,
    'priority_reason', v_topic.priority_reason
  );
end;
$function$;

revoke all on function public.sarina_admin_set_shared_research_priority(text,numeric,text) from public, anon;
grant execute on function public.sarina_admin_set_shared_research_priority(text,numeric,text) to authenticated;
