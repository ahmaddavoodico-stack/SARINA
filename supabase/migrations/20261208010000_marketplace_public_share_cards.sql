-- Public, consent-safe share cards for marketplace products.
-- Only published products from verified sellers can be resolved by an anonymous share link.
create or replace function public.get_marketplace_public_share_card(
  p_item_type text,
  p_item_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  result jsonb;
begin
  if p_item_type = 'farmer_offer' then
    select jsonb_build_object(
      'item_type', 'farmer_offer',
      'item_id', o.id,
      'title', p.name,
      'description', p.description,
      'images', p.image_urls,
      'category', c.name_fa,
      'seller_label', case
        when o.buyer_disclosure_level = 'producer_name' then coalesce(nullif(o.public_producer_name, ''), s.display_name)
        when o.buyer_disclosure_level = 'farm_name' then f.farm_name
        else null
      end,
      'origin_region', case when o.buyer_disclosure_level in ('region_only','farm_name','producer_name') then s.region else null end,
      'origin_country', p.origin_country,
      'availability_state', o.availability_state,
      'expected_quantity', o.expected_quantity,
      'unit_label', o.unit_label,
      'quantity_source', o.quantity_source,
      'quantity_confidence', o.quantity_confidence,
      'expected_ready_date', o.expected_ready_date,
      'packaging_capabilities', o.packaging_capabilities,
      'quality_claims', o.quality_claims,
      'quality_evidence_status', o.quality_evidence_status,
      'created_at', o.created_at
    ) into result
    from public.marketplace_produce_offers o
    join public.marketplace_products p on p.id = o.product_id
    join public.marketplace_sellers s on s.id = o.seller_id
    join public.farms f on f.id = o.farm_id
    left join public.marketplace_categories c on c.id = p.category_id
    where o.id = p_item_id
      and o.offer_status = 'published'
      and o.farmer_approved_at is not null
      and s.verification_status = 'verified'
      and p.status = 'published';
  elsif p_item_type = 'catalog_product' then
    select jsonb_build_object(
      'item_type', 'catalog_product',
      'item_id', p.id,
      'title', p.name,
      'description', p.description,
      'images', p.image_urls,
      'category', c.name_fa,
      'seller_label', s.display_name,
      'seller_type', s.seller_type,
      'origin_region', p.origin_region,
      'origin_country', p.origin_country,
      'quality_grade', p.quality_grade,
      'pricing_model', p.pricing_model,
      'price', p.price,
      'currency', p.currency,
      'unit_label', p.unit_label,
      'minimum_order_qty', p.minimum_order_qty,
      'created_at', p.published_at
    ) into result
    from public.marketplace_products p
    join public.marketplace_sellers s on s.id = p.seller_id
    left join public.marketplace_categories c on c.id = p.category_id
    where p.id = p_item_id
      and p.market_section = 'company_supplies'
      and p.status = 'published'
      and s.verification_status = 'verified';
  else
    raise exception 'Unsupported marketplace share item type' using errcode = '22023';
  end if;
  return result;
end;
$function$;

revoke all on function public.get_marketplace_public_share_card(text, uuid) from public;
grant execute on function public.get_marketplace_public_share_card(text, uuid) to anon, authenticated;
