alter table public.marketplace_sellers
  add column if not exists is_produce_market_profile boolean not null default false;
create unique index if not exists marketplace_sellers_produce_profile_owner_unique
  on public.marketplace_sellers(owner_user_id)
  where seller_type = 'farmer' and is_produce_market_profile = true;

drop view if exists public.marketplace_produce_offers_public;
create view public.marketplace_produce_offers_public
with (security_invoker = true) as
select
  o.id,
  p.name,
  p.description,
  case when o.buyer_disclosure_level <> 'anonymous'
    then coalesce(p.origin_country, s.country_code) else null end as origin_country,
  case when o.buyer_disclosure_level in ('region_only','farm_name','producer_name')
    then coalesce(p.origin_region, s.region) else null end as origin_region,
  p.image_urls,
  o.availability_state,
  o.expected_quantity,
  o.unit_label,
  o.quantity_source,
  o.quantity_confidence,
  o.expected_ready_date,
  o.packaging_capabilities,
  o.quality_claims,
  o.quality_evidence_status,
  o.buyer_disclosure_level,
  case
    when o.buyer_disclosure_level = 'producer_name' then o.public_producer_name
    when o.buyer_disclosure_level = 'farm_name' then o.public_farm_name
    else null
  end as producer_label,
  o.created_at,
  o.updated_at
from public.marketplace_produce_offers o
join public.marketplace_products p on p.id = o.product_id
join public.marketplace_sellers s on s.id = o.seller_id
where o.offer_status = 'published'
  and o.farmer_approved_at is not null
  and s.verification_status = 'verified'
  and p.status = 'published';
grant select on public.marketplace_produce_offers_public to authenticated;
