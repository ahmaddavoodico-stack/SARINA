create or replace view public.marketplace_product_packaging_options_public
with (security_barrier = true)
as
select distinct
  po.id, po.product_id, po.packaging_type, po.display_name, po.package_weight_kg,
  po.packaging_product_id, po.packaging_unit_cost, po.labor_cost_per_package,
  po.available_package_qty, po.currency, pp.name as packaging_product_name,
  pp.unit_label as packaging_product_unit, pp.seller_id as packaging_supplier_id
from public.marketplace_product_packaging_options po
join public.marketplace_products p
  on p.id=po.product_id and p.status='published' and p.market_section='farmer_products'
join public.marketplace_sellers farmer
  on farmer.id=po.seller_id and farmer.verification_status='verified'
join public.marketplace_produce_offers offer
  on offer.product_id=po.product_id and offer.seller_id=po.seller_id
 and offer.offer_status='published' and offer.farmer_approved_at is not null
left join public.marketplace_products pp
  on pp.id=po.packaging_product_id and pp.market_section='company_supplies' and pp.status='published'
left join public.marketplace_sellers package_supplier
  on package_supplier.id=pp.seller_id and package_supplier.verification_status='verified'
where po.is_active=true and po.farmer_approved_at is not null
  and (po.packaging_type='bulk' or (pp.id is not null and package_supplier.id is not null));