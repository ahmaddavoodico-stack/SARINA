-- Public storefront access is intentionally read-only and scoped to verified sellers.
-- Column-level grants keep private seller identity/contact fields out of the public API.
GRANT SELECT (id, seller_type, verification_status, country_code, region)
ON TABLE public.marketplace_sellers TO anon;

CREATE POLICY marketplace_sellers_public_verified_read
ON public.marketplace_sellers
FOR SELECT TO anon
USING (verification_status = 'verified');

-- Expose only fields already selected by marketplace_produce_offers_public.
GRANT SELECT (
  id, product_id, seller_id, offer_status, farmer_approved_at,
  buyer_disclosure_level, availability_state, expected_quantity,
  unit_label, quantity_source, quantity_confidence, expected_ready_date,
  packaging_capabilities, quality_claims, quality_evidence_status,
  public_farm_name, public_producer_name, created_at, updated_at
)
ON TABLE public.marketplace_produce_offers TO anon;

CREATE POLICY marketplace_produce_offers_public_approved_read
ON public.marketplace_produce_offers
FOR SELECT TO anon
USING (offer_status = 'published' AND farmer_approved_at IS NOT NULL);
