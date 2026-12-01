drop policy if exists marketplace_produce_offers_insert on public.marketplace_produce_offers;
create policy marketplace_produce_offers_insert on public.marketplace_produce_offers
for insert to authenticated
with check (
  private.marketplace_seller_is_owner(seller_id)
  and exists (
    select 1 from public.farms f
    where f.id = farm_id and f.owner_user_id = public.current_sarina_user_id()
  )
  and exists (
    select 1 from public.crop_cycles c
    where c.id = crop_cycle_id and c.farm_id = farm_id
      and c.status in ('active','planned')
  )
  and exists (
    select 1 from public.marketplace_products p
    where p.id = product_id and p.seller_id = seller_id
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
    where f.id = farm_id and f.owner_user_id = public.current_sarina_user_id()
  )
  and exists (
    select 1 from public.crop_cycles c
    where c.id = crop_cycle_id and c.farm_id = farm_id
      and c.status in ('active','planned')
  )
  and exists (
    select 1 from public.marketplace_products p
    where p.id = product_id and p.seller_id = seller_id
      and p.market_section = 'farmer_products'
  )
  and (farmer_approved_at is null or farmer_approved_by = public.current_sarina_user_id())
  and offer_status <> 'published'
  and availability_state in ('pre_harvest','ready_for_packaging')
  and quality_evidence_status in ('not_provided','farmer_declared')
  and (buyer_disclosure_level = 'farm_name' or public_farm_name is null)
  and (buyer_disclosure_level = 'producer_name' or public_producer_name is null)
);
drop policy if exists marketplace_external_outreach_owner_all on public.marketplace_external_outreach;
create policy marketplace_external_outreach_owner_all on public.marketplace_external_outreach
for all to authenticated
using (private.marketplace_seller_is_owner(seller_id))
with check (
  private.marketplace_seller_is_owner(seller_id)
  and exists (
    select 1 from public.marketplace_produce_offers o
    where o.id = offer_id and o.seller_id = seller_id
      and (
        public.marketplace_external_outreach.status in ('draft','closed','reply_recorded')
        or (
          public.marketplace_external_outreach.status in ('approved','copied','sent_manually')
          and o.external_outreach_allowed = true
        )
      )
  )
);
