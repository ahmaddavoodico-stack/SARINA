CREATE OR REPLACE VIEW public.marketplace_produce_offers_public
WITH (security_invoker = true)
AS
SELECT
  o.id,
  p.name,
  p.description,
  CASE
    WHEN o.buyer_disclosure_level <> 'anonymous'
    THEN COALESCE(p.origin_country, s.country_code)
    ELSE NULL::text
  END AS origin_country,
  CASE
    WHEN o.buyer_disclosure_level = ANY (ARRAY['region_only','farm_name','producer_name']::text[])
    THEN COALESCE(p.origin_region, s.region)
    ELSE NULL::text
  END AS origin_region,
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
  CASE
    WHEN o.buyer_disclosure_level = 'producer_name' THEN o.public_producer_name
    WHEN o.buyer_disclosure_level = 'farm_name' THEN o.public_farm_name
    ELSE NULL::text
  END AS producer_label,
  o.created_at,
  o.updated_at,
  p.category_id
FROM public.marketplace_produce_offers o
JOIN public.marketplace_products p ON p.id = o.product_id
JOIN public.marketplace_sellers s ON s.id = o.seller_id
WHERE o.offer_status = 'published'
  AND o.farmer_approved_at IS NOT NULL
  AND s.verification_status = 'verified'
  AND p.status = 'published';
