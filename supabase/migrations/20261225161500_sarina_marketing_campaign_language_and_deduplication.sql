alter table private.sarina_marketing_campaigns
  add column language text not null default 'auto'
  check (language in ('auto','fa','en','ar','ru','zh-CN'));

drop function if exists public.admin_create_marketing_campaign(text,text,uuid,text,text,text,text);
create function public.admin_create_marketing_campaign(
  p_name text,p_item_type text,p_item_id uuid,p_source text,p_medium text,
  p_campaign text,p_content text default '',p_language text default 'auto'
)
returns table(
  id uuid,campaign_code text,name text,item_type text,item_id uuid,source text,medium text,
  campaign text,content text,language text,created_at timestamptz
)
language plpgsql security definer set search_path = ''
as $function$
declare
  v_name text := pg_catalog.btrim(coalesce(p_name, ''));
  v_source text := pg_catalog.lower(pg_catalog.regexp_replace(coalesce(p_source, 'instagram'), '[^a-zA-Z0-9_-]+', '_', 'g'));
  v_medium text := pg_catalog.lower(pg_catalog.regexp_replace(coalesce(p_medium, 'paid_social'), '[^a-zA-Z0-9_-]+', '_', 'g'));
  v_campaign text := pg_catalog.btrim(coalesce(nullif(p_campaign, ''), p_name, 'sarina_campaign'));
  v_content text := pg_catalog.btrim(coalesce(p_content, ''));
  v_language text := coalesce(nullif(p_language,''),'auto');
  v_code text := pg_catalog.substr(pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''), 1, 12);
begin
  if auth.uid() is null or not private.is_sarina_admin() then
    raise exception 'Central administrator access required' using errcode = '42501';
  end if;
  if pg_catalog.length(v_name) not between 2 and 120 or p_item_id is null
     or p_item_type not in ('farmer_offer','catalog_product')
     or pg_catalog.length(v_source) not between 1 and 80
     or pg_catalog.length(v_medium) not between 1 and 80
     or pg_catalog.length(v_campaign) not between 1 and 120
     or pg_catalog.length(v_content) > 120
     or v_language not in ('auto','fa','en','ar','ru','zh-CN') then
    raise exception 'Campaign details are invalid' using errcode = '22023';
  end if;
  if p_item_type = 'farmer_offer' and not exists (
    select 1 from public.marketplace_produce_offers o
    join public.marketplace_products p on p.id = o.product_id
    join public.marketplace_sellers s on s.id = o.seller_id
    where o.id = p_item_id and o.offer_status = 'published'
      and o.farmer_approved_at is not null and s.verification_status = 'verified'
      and p.status = 'published'
  ) then
    raise exception 'Only published, farmer-approved offers from verified sellers can be promoted' using errcode = '22023';
  end if;
  if p_item_type = 'catalog_product' and not exists (
    select 1 from public.marketplace_products p
    join public.marketplace_sellers s on s.id = p.seller_id
    where p.id = p_item_id and p.market_section = 'company_supplies'
      and p.status = 'published' and s.verification_status = 'verified'
  ) then
    raise exception 'Only published products from verified sellers can be promoted' using errcode = '22023';
  end if;
  insert into private.sarina_marketing_campaigns(name,campaign_code,item_type,item_id,source,medium,campaign,content,language,created_by)
  values(v_name,v_code,p_item_type,p_item_id,v_source,v_medium,v_campaign,v_content,v_language,auth.uid());
  return query select c.id,c.campaign_code,c.name,c.item_type,c.item_id,c.source,c.medium,c.campaign,c.content,c.language,c.created_at
    from private.sarina_marketing_campaigns c where c.campaign_code=v_code;
end;
$function$;

drop function if exists public.admin_list_marketing_campaigns();
create function public.admin_list_marketing_campaigns()
returns table(
  id uuid,campaign_code text,name text,item_type text,item_id uuid,source text,medium text,
  campaign text,content text,language text,created_at timestamptz,
  product_views bigint,chat_opens bigint,conversations bigint
)
language plpgsql security definer set search_path = ''
as $function$
begin
  if auth.uid() is null or not private.is_sarina_admin() then
    raise exception 'Central administrator access required' using errcode = '42501';
  end if;
  return query
    select c.id,c.campaign_code,c.name,c.item_type,c.item_id,c.source,c.medium,c.campaign,c.content,c.language,c.created_at,
      (select pg_catalog.count(*) from private.sarina_marketing_events e where e.campaign_id=c.id and e.event_type='product_view'),
      (select pg_catalog.count(*) from private.sarina_marketing_events e where e.campaign_id=c.id and e.event_type='sales_chat_open'),
      (select pg_catalog.count(*) from private.sales_gateway_sessions s where s.attribution->>'campaign_id'=c.campaign_code)
    from private.sarina_marketing_campaigns c order by c.created_at desc;
end;
$function$;

create or replace function public.sarina_marketing_record_event(
  p_campaign_code text,p_item_type text,p_item_id uuid,p_event_type text,p_visitor_hash text,
  p_locale text,p_source text,p_medium text,p_campaign text,p_content text,p_referrer_host text
)
returns boolean language plpgsql security definer set search_path = ''
as $function$
declare v_campaign_id uuid;
begin
  if p_item_type not in ('farmer_offer','catalog_product') or p_event_type not in ('product_view','sales_chat_open')
     or p_item_id is null or p_visitor_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Marketing event is invalid' using errcode = '22023';
  end if;
  if p_campaign_code is not null and pg_catalog.length(p_campaign_code) between 1 and 32 then
    select c.id into v_campaign_id from private.sarina_marketing_campaigns c
    where c.campaign_code=p_campaign_code and c.is_active=true
      and c.item_type=p_item_type and c.item_id=p_item_id;
  end if;
  if exists (
    select 1 from private.sarina_marketing_events e
    where e.visitor_hash=p_visitor_hash and e.item_type=p_item_type and e.item_id=p_item_id
      and e.event_type=p_event_type and e.campaign_id is not distinct from v_campaign_id
      and e.source=coalesce(nullif(p_source,''),'direct')
      and e.created_at > pg_catalog.now() - interval '30 minutes'
  ) then return false; end if;
  insert into private.sarina_marketing_events(
    campaign_id,item_type,item_id,event_type,visitor_hash,locale,source,medium,campaign,content,referrer_host
  ) values (
    v_campaign_id,p_item_type,p_item_id,p_event_type,p_visitor_hash,
    coalesce(nullif(p_locale,''),'en'),coalesce(nullif(p_source,''),'direct'),
    coalesce(nullif(p_medium,''),'direct'),coalesce(p_campaign,''),coalesce(p_content,''),coalesce(p_referrer_host,'')
  );
  return true;
end;
$function$;

revoke all on function public.admin_create_marketing_campaign(text,text,uuid,text,text,text,text,text) from public, anon;
grant execute on function public.admin_create_marketing_campaign(text,text,uuid,text,text,text,text,text) to authenticated;
revoke all on function public.admin_list_marketing_campaigns() from public, anon;
grant execute on function public.admin_list_marketing_campaigns() to authenticated;
