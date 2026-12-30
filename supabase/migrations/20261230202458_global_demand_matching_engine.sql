-- Global demand engine: enrich existing buyer requirements and centralize matching.
alter table public.marketplace_buyer_requirements
  add column if not exists minimum_quantity numeric,
  add column if not exists delivery_window_start date,
  add column if not exists delivery_window_end date,
  add column if not exists preferred_origin_countries text[] not null default '{}',
  add column if not exists target_unit_price numeric,
  add column if not exists price_currency char(3),
  add column if not exists max_shipping_cost numeric,
  add column if not exists shipping_currency char(3);

alter table public.marketplace_buyer_requirements
  add constraint marketplace_buyer_requirements_minimum_quantity_check check (minimum_quantity is null or minimum_quantity > 0),
  add constraint marketplace_buyer_requirements_delivery_window_check check (delivery_window_start is null or delivery_window_end is null or delivery_window_start <= delivery_window_end),
  add constraint marketplace_buyer_requirements_target_price_check check (target_unit_price is null or target_unit_price > 0),
  add constraint marketplace_buyer_requirements_price_currency_check check (price_currency is null or price_currency ~ '^[A-Z]{3}$'),
  add constraint marketplace_buyer_requirements_shipping_cost_check check (max_shipping_cost is null or max_shipping_cost >= 0),
  add constraint marketplace_buyer_requirements_shipping_currency_check check (shipping_currency is null or shipping_currency ~ '^[A-Z]{3}$');

grant select (minimum_quantity, delivery_window_start, delivery_window_end, preferred_origin_countries, target_unit_price, price_currency, max_shipping_cost, shipping_currency) on public.marketplace_buyer_requirements to authenticated;
grant insert (minimum_quantity, delivery_window_start, delivery_window_end, preferred_origin_countries, target_unit_price, price_currency, max_shipping_cost, shipping_currency) on public.marketplace_buyer_requirements to authenticated;
grant update (minimum_quantity, delivery_window_start, delivery_window_end, preferred_origin_countries, target_unit_price, price_currency, max_shipping_cost, shipping_currency) on public.marketplace_buyer_requirements to authenticated;

create or replace view public.marketplace_buyer_requirements_public
with (security_invoker = true) as
select id, organization_id, buyer_label, buyer_type, country, region, city, crop_name, variety_label,
  target_quantity, unit_label, needed_by, quality_requirements, packaging_requirements, certifications,
  logistics_requirements, status, created_at, updated_at, minimum_quantity, delivery_window_start,
  delivery_window_end, preferred_origin_countries, target_unit_price, price_currency, max_shipping_cost, shipping_currency
from public.marketplace_buyer_requirements;
grant select on public.marketplace_buyer_requirements_public to authenticated;

create or replace function public.match_marketplace_global_demand(
  p_requirement_ids uuid[] default null,
  p_offer_ids uuid[] default null
)
returns table (
  requirement_id uuid, buyer_label text, buyer_type text, destination_country text, crop_name text,
  target_quantity numeric, minimum_quantity numeric, demand_unit text, offer_id uuid, product_id uuid,
  product_name text, producer_label text, origin_country text, origin_region text,
  available_quantity numeric, offer_unit text, expected_ready_date date, quality_grade text,
  product_price numeric, product_currency text, match_score integer, match_level text, reasons text[], gaps text[]
)
language plpgsql security definer set search_path = public, pg_temp
as $function$
begin
  if auth.uid() is null or public.current_sarina_user_id() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_requirement_ids),0)=0 and coalesce(cardinality(p_offer_ids),0)=0 then
    raise exception 'At least one requirement or offer id is required' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_requirement_ids),0)>0 and coalesce(cardinality(p_offer_ids),0)>0 then
    raise exception 'Pass requirement ids or offer ids, not both' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_offer_ids),0)>0 and exists (
    select 1 from unnest(p_offer_ids) requested(id)
    left join public.marketplace_produce_offers o on o.id=requested.id
    left join public.marketplace_sellers s on s.id=o.seller_id
    where o.id is null or s.owner_user_id is distinct from public.current_sarina_user_id()
  ) then raise exception 'Offer access denied' using errcode='42501'; end if;
  if coalesce(cardinality(p_requirement_ids),0)>0 and exists (
    select 1 from unnest(p_requirement_ids) requested(id)
    left join public.marketplace_buyer_requirements r on r.id=requested.id
    where r.id is null or r.status<>'open'
  ) then raise exception 'Only open buyer requirements can be matched' using errcode='42501'; end if;

  return query
  with needs as (
    select r.id req_id,r.buyer_label,r.buyer_type,r.country destination_country,r.crop_name,
      r.variety_label requested_variety,r.target_quantity,r.minimum_quantity,r.unit_label demand_unit,
      r.needed_by,r.delivery_window_start,r.delivery_window_end,r.quality_requirements,
      r.packaging_requirements,r.certifications,r.preferred_origin_countries,r.target_unit_price,
      r.price_currency,r.max_shipping_cost,r.logistics_requirements
    from public.marketplace_buyer_requirements r
    where r.status='open' and (coalesce(cardinality(p_requirement_ids),0)=0 or r.id=any(p_requirement_ids))
  ),
  offers as (
    select o.id offer_id,o.product_id,o.expected_quantity,o.reserved_quantity,o.unit_label offer_unit,
      o.expected_ready_date,o.packaging_capabilities,o.quality_claims,o.quality_evidence_status,
      o.buyer_disclosure_level,o.public_farm_name,o.public_producer_name,p.name product_name,
      p.origin_country,p.origin_region,p.quality_grade,p.price product_price,p.currency::text product_currency,
      p.production_capacity_qty,p.production_reserved_qty,p.specifications,s.country_code seller_country_code,
      c.crop_label,c.variety_label offer_variety,o.created_at offer_created_at
    from public.marketplace_produce_offers o
    join public.marketplace_products p on p.id=o.product_id
    join public.marketplace_sellers s on s.id=o.seller_id
    left join public.crop_cycles c on c.id=o.crop_cycle_id
    where o.offer_status='published' and o.farmer_approved_at is not null
      and s.verification_status='verified' and p.status='published'
      and (coalesce(cardinality(p_offer_ids),0)=0 or o.id=any(p_offer_ids))
  ),
  pairs as (
    select n.*,o.*,
      case when o.expected_quantity is null and o.production_capacity_qty is null then null
        else greatest(0::numeric,coalesce(o.expected_quantity,o.production_capacity_qty,0)
          -coalesce(o.reserved_quantity,0)-coalesce(o.production_reserved_qty,0)) end available_qty,
      (n.requested_variety is null or btrim(n.requested_variety)='' or
        (o.offer_variety is not null and lower(btrim(o.offer_variety))=lower(btrim(n.requested_variety)))) variety_ok,
      (n.target_quantity is null or (n.demand_unit=o.offer_unit and
        greatest(0::numeric,coalesce(o.expected_quantity,o.production_capacity_qty,0)
          -coalesce(o.reserved_quantity,0)-coalesce(o.production_reserved_qty,0))>=coalesce(n.minimum_quantity,n.target_quantity))) minimum_ok,
      (n.target_quantity is null or (n.demand_unit=o.offer_unit and
        greatest(0::numeric,coalesce(o.expected_quantity,o.production_capacity_qty,0)
          -coalesce(o.reserved_quantity,0)-coalesce(o.production_reserved_qty,0))>=n.target_quantity)) target_ok,
      ((n.delivery_window_start is null and n.delivery_window_end is null and n.needed_by is null) or
        (o.expected_ready_date is not null and (n.delivery_window_start is null or o.expected_ready_date>=n.delivery_window_start)
        and (coalesce(n.delivery_window_end,n.needed_by) is null or o.expected_ready_date<=coalesce(n.delivery_window_end,n.needed_by)))) date_ok,
      (n.quality_requirements is null or btrim(n.quality_requirements)='' or
        (o.quality_grade is not null and (lower(n.quality_requirements) like '%'||lower(o.quality_grade)||'%' or lower(o.quality_grade) like '%'||lower(n.quality_requirements)||'%')) or
        (o.quality_claims is not null and lower(o.quality_claims) like '%'||lower(n.quality_requirements)||'%')) quality_ok,
      (n.packaging_requirements is null or btrim(n.packaging_requirements)='' or exists(
        select 1 from unnest(coalesce(o.packaging_capabilities,'{}'::text[])) cap
        where lower(n.packaging_requirements) like '%'||lower(cap)||'%' or lower(cap) like '%'||lower(n.packaging_requirements)||'%')) packaging_ok,
      (coalesce(cardinality(n.certifications),0)=0 or
        (jsonb_typeof(coalesce(o.specifications->'certifications','[]'::jsonb))='array' and not exists(
          select 1 from unnest(n.certifications) rc where not exists(
            select 1 from jsonb_array_elements_text(o.specifications->'certifications') dc
            where lower(btrim(dc))=lower(btrim(rc)))))) certs_ok,
      (coalesce(cardinality(n.preferred_origin_countries),0)=0 or exists(
        select 1 from unnest(n.preferred_origin_countries) pref
        where upper(pref)=upper(coalesce(o.seller_country_code,'')) or upper(pref)=upper(coalesce(o.origin_country,'')))) origin_ok,
      (n.target_unit_price is null or (o.product_price is not null and n.price_currency is not null
        and upper(o.product_currency)=upper(n.price_currency) and o.product_price<=n.target_unit_price)) price_ok
    from needs n cross join offers o
    where lower(regexp_replace(replace(replace(coalesce(o.crop_label,o.product_name,''),'ي','ی'),'ك','ک'),'[[:space:][:punct:]]+',' ','g'))
      like '%'||lower(regexp_replace(replace(replace(coalesce(n.crop_name,''),'ي','ی'),'ك','ک'),'[[:space:][:punct:]]+',' ','g'))||'%'
      or lower(regexp_replace(replace(replace(coalesce(n.crop_name,''),'ي','ی'),'ك','ک'),'[[:space:][:punct:]]+',' ','g'))
      like '%'||lower(regexp_replace(replace(replace(coalesce(o.crop_label,o.product_name,''),'ي','ی'),'ك','ک'),'[[:space:][:punct:]]+',' ','g'))||'%'
  ),
  scored as (
    select p.*,(25
      +case when p.requested_variety is not null and btrim(p.requested_variety)<>'' and p.variety_ok then 10 else 0 end
      +case when p.target_quantity is null or p.demand_unit<>p.offer_unit then 0 when p.target_ok then 20
        when p.available_qty>0 and p.available_qty/nullif(p.target_quantity,0)>=0.5 then 12 when p.available_qty>0 then 5 else 0 end
      +case when (p.delivery_window_start is not null or p.delivery_window_end is not null or p.needed_by is not null) and p.date_ok then 15 else 0 end
      +case when p.quality_requirements is not null and btrim(p.quality_requirements)<>'' and p.quality_ok then 10 else 0 end
      +case when p.packaging_requirements is not null and btrim(p.packaging_requirements)<>'' and p.packaging_ok then 5 else 0 end
      +case when coalesce(cardinality(p.certifications),0)>0 and p.certs_ok then 5 else 0 end
      +case when coalesce(cardinality(p.preferred_origin_countries),0)>0 and p.origin_ok then 5 else 0 end
      +case when p.target_unit_price is not null and p.price_ok then 5 else 0 end)::integer score
    from pairs p
  )
  select s.req_id,s.buyer_label,s.buyer_type,s.destination_country,s.crop_name,s.target_quantity,
    s.minimum_quantity,s.demand_unit,s.offer_id,s.product_id,s.product_name,
    case when s.buyer_disclosure_level='producer_name' then s.public_producer_name
      when s.buyer_disclosure_level='farm_name' then s.public_farm_name else null end,
    case when s.buyer_disclosure_level='anonymous' then null else coalesce(s.origin_country,s.seller_country_code) end,
    case when s.buyer_disclosure_level in ('region_only','farm_name','producer_name') then s.origin_region else null end,
    s.available_qty,s.offer_unit,s.expected_ready_date,s.quality_grade,s.product_price,s.product_currency,s.score,
    case when s.score>=75 then 'strong' when s.score>=50 then 'medium' else 'preliminary' end,
    array_remove(array['نوع محصول با نیاز خریدار هم‌خوان است.',
      case when s.requested_variety is not null and btrim(s.requested_variety)<>'' and s.variety_ok then 'رقم محصول با درخواست خریدار تطبیق دارد.' end,
      case when s.target_quantity is not null and s.demand_unit=s.offer_unit and s.target_ok then 'مقدار عرضه نیاز خریدار را پوشش می‌دهد.' end,
      case when s.expected_ready_date is not null and s.date_ok then 'زمان آمادگی با بازه تحویل هم‌خوان است.' end,
      case when s.quality_requirements is not null and btrim(s.quality_requirements)<>'' and s.quality_ok then 'اطلاعات کیفیت با درخواست هم‌پوشانی دارد؛ مدرک نیز باید بررسی شود.' end,
      case when s.packaging_requirements is not null and btrim(s.packaging_requirements)<>'' and s.packaging_ok then 'قابلیت بسته‌بندی با درخواست هم‌خوان است.' end,
      case when coalesce(cardinality(s.certifications),0)>0 and s.certs_ok then 'گواهی‌های اعلام‌شده با درخواست تطبیق دارند؛ اعتبار مدارک باید بررسی شود.' end,
      case when coalesce(cardinality(s.preferred_origin_countries),0)>0 and s.origin_ok then 'مبدأ عرضه با ترجیح خریدار هم‌خوان است.' end,
      case when s.target_unit_price is not null and s.price_ok then 'قیمت در سقف بودجه خریدار است.' end]::text[],null),
    array_remove(array[
      case when s.requested_variety is not null and btrim(s.requested_variety)<>'' and not s.variety_ok then 'رقم عرضه با درخواست تطابق ندارد.' end,
      case when s.target_quantity is not null and s.demand_unit<>s.offer_unit then 'واحد مقدار متفاوت است؛ تبدیل معتبر لازم است.' end,
      case when s.target_quantity is not null and s.demand_unit=s.offer_unit and not s.minimum_ok then 'مقدار عرضه کمتر از حداقل موردنیاز خریدار است.' end,
      case when s.target_quantity is not null and s.demand_unit=s.offer_unit and not s.target_ok and s.available_qty>0 then 'عرضه فقط بخشی از مقدار هدف را پوشش می‌دهد.' end,
      case when (s.delivery_window_start is not null or s.delivery_window_end is not null or s.needed_by is not null) and not s.date_ok then 'زمان آمادگی با بازه تحویل سازگار نیست یا ثبت نشده است.' end,
      case when s.quality_requirements is not null and btrim(s.quality_requirements)<>'' and not s.quality_ok then 'شواهد یا مشخصات کیفیت کافی نیست.' end,
      case when s.packaging_requirements is not null and btrim(s.packaging_requirements)<>'' and not s.packaging_ok then 'قابلیت بسته‌بندی درخواستی ثبت نشده است.' end,
      case when coalesce(cardinality(s.certifications),0)>0 and not s.certs_ok then 'گواهی درخواستی در مشخصات عرضه اعلام نشده است.' end,
      case when coalesce(cardinality(s.preferred_origin_countries),0)>0 and not s.origin_ok then 'مبدأ عرضه با کشورهای ترجیحی تطابق ندارد.' end,
      case when s.target_unit_price is not null and not s.price_ok then 'قیمت یا ارز عرضه با سقف بودجه تطبیق ندارد.' end,
      case when s.max_shipping_cost is not null then 'هزینه حمل این مسیر هنوز قیمت‌گذاری نشده و نیازمند استعلام است.' end,
      case when s.logistics_requirements is not null and btrim(s.logistics_requirements)<>'' then 'الزامات لجستیکی باید با مسیر و شرکت حمل بررسی شود.' end,
      case when s.quality_evidence_status<>'specialist_verified' then 'کیفیت هنوز تأیید مستقل متخصص ندارد.' end]::text[],null)
  from scored s order by s.score desc;
end;
$function$;

revoke all on function public.match_marketplace_global_demand(uuid[],uuid[]) from public,anon;
grant execute on function public.match_marketplace_global_demand(uuid[],uuid[]) to authenticated;
