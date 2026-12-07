-- Enforce exact ownership links across farmer offers, external outreach and Manus briefs.
-- Previous policy expressions accidentally compared inner-table columns with themselves.

drop policy if exists marketplace_produce_offers_insert on public.marketplace_produce_offers;
create policy marketplace_produce_offers_insert on public.marketplace_produce_offers
for insert to authenticated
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
      and c.status in ('active','planned')
  )
  and exists (
    select 1 from public.marketplace_products p
    where p.id = marketplace_produce_offers.product_id
      and p.seller_id = marketplace_produce_offers.seller_id
      and p.market_section = 'farmer_products'
  )
  and (farmer_approved_at is null or farmer_approved_by = public.current_sarina_user_id())
  and offer_status <> 'published'
  and availability_state in ('pre_harvest','ready_for_packaging')
  and quality_evidence_status in ('not_provided','farmer_declared')
  and (buyer_disclosure_level = 'farm_name' or public_farm_name is null)
  and (buyer_disclosure_level = 'producer_name' or public_producer_name is null)
);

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
      and private.marketplace_seller_is_verified(seller_id)
      and exists (
        select 1 from public.marketplace_products p
        where p.id = marketplace_produce_offers.product_id
          and p.status = 'published'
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

drop policy if exists marketplace_external_outreach_owner_all on public.marketplace_external_outreach;
create policy marketplace_external_outreach_owner_all on public.marketplace_external_outreach
for all to authenticated
using (private.marketplace_seller_is_owner(seller_id))
with check (
  private.marketplace_seller_is_owner(seller_id)
  and exists (
    select 1 from public.marketplace_produce_offers o
    where o.id = marketplace_external_outreach.offer_id
      and o.seller_id = marketplace_external_outreach.seller_id
      and (
        marketplace_external_outreach.status in ('draft','closed','reply_recorded')
        or (
          marketplace_external_outreach.status in ('approved','copied','sent_manually')
          and o.external_outreach_allowed = true
          and o.offer_status = 'published'
          and private.marketplace_seller_is_verified(o.seller_id)
        )
      )
  )
);

drop policy if exists marketplace_manus_offer_briefs_owner_all on public.marketplace_manus_offer_briefs;
create policy marketplace_manus_offer_briefs_owner_all on public.marketplace_manus_offer_briefs
for all to authenticated
using (private.marketplace_seller_is_owner(seller_id))
with check (
  private.marketplace_seller_is_owner(seller_id)
  and exists (
    select 1 from public.marketplace_produce_offers o
    where o.id = marketplace_manus_offer_briefs.offer_id
      and o.seller_id = marketplace_manus_offer_briefs.seller_id
  )
);
