-- Final owner-link correction after the later outreach-verification policy migration.
drop policy if exists marketplace_produce_offers_update on public.marketplace_produce_offers;
create policy marketplace_produce_offers_update on public.marketplace_produce_offers
for update to authenticated
using (private.marketplace_seller_is_owner(seller_id))
with check (
  private.marketplace_seller_is_owner(seller_id)
  and exists (
    select 1 from public.farms f
    where f.id = marketplace_produce_offers.farm_id
      and f.owner_user_id = public.current_sarina_user_id()
  )
  and exists (
    select 1 from public.crop_cycles c
    where c.id = marketplace_produce_offers.crop_cycle_id
      and c.farm_id = marketplace_produce_offers.farm_id
  )
  and exists (
    select 1 from public.marketplace_products p
    where p.id = marketplace_produce_offers.product_id
      and p.seller_id = marketplace_produce_offers.seller_id
      and p.market_section = 'farmer_products'
  )
  and (farmer_approved_at is null or farmer_approved_by = public.current_sarina_user_id())
  and (
    offer_status <> 'published'
    or (
      farmer_approved_at is not null
      and farmer_approved_by = public.current_sarina_user_id()
      and exists (
        select 1 from public.marketplace_products p
        where p.id = marketplace_produce_offers.product_id
          and p.status = 'published'
      )
      and (
        private.marketplace_seller_is_verified(seller_id)
        or external_outreach_allowed = false
      )
    )
  )
  and availability_state in ('pre_harvest','ready_for_packaging')
  and quality_evidence_status in ('not_provided','farmer_declared')
  and (buyer_disclosure_level = 'farm_name' or public_farm_name is null)
  and (buyer_disclosure_level = 'producer_name' or public_producer_name is null)
  and (
    external_outreach_allowed = false
    or (
      offer_status = 'published'
      and farmer_approved_at is not null
      and private.marketplace_seller_is_verified(seller_id)
    )
  )
);
