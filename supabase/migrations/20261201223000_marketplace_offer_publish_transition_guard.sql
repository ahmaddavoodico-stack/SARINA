create or replace function public.guard_marketplace_produce_offer_publication()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $function$
begin
  if new.offer_status = 'published'
     and (tg_op = 'INSERT' or old.offer_status is distinct from 'published') then
    if new.farmer_approved_at is null or new.farmer_approved_by is null then
      raise exception 'Farmer approval is required before publication' using errcode = '42501';
    end if;
    if not private.marketplace_seller_is_verified(new.seller_id) then
      raise exception 'Verified farmer seller profile is required before publication' using errcode = '42501';
    end if;
    if not exists (
      select 1 from public.marketplace_products p
      where p.id = new.product_id and p.seller_id = new.seller_id and p.status = 'published'
    ) then
      raise exception 'Published product catalog is required before offer publication' using errcode = '42501';
    end if;
    if not exists (
      select 1 from public.crop_cycles c
      where c.id = new.crop_cycle_id and c.farm_id = new.farm_id
        and c.status in ('active','planned')
    ) then
      raise exception 'Only active or planned crop cycles can be newly published' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$function$;
revoke all on function public.guard_marketplace_produce_offer_publication() from public, anon, authenticated;
drop trigger if exists marketplace_produce_offer_publication_guard on public.marketplace_produce_offers;
create trigger marketplace_produce_offer_publication_guard
before insert or update of offer_status on public.marketplace_produce_offers
for each row execute function public.guard_marketplace_produce_offer_publication();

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
  )
  and exists (
    select 1 from public.marketplace_products p
    where p.id = product_id and p.seller_id = seller_id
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
        where p.id = product_id and p.status = 'published'
      )
    )
  )
  and availability_state in ('pre_harvest','ready_for_packaging')
  and quality_evidence_status in ('not_provided','farmer_declared')
  and (buyer_disclosure_level = 'farm_name' or public_farm_name is null)
  and (buyer_disclosure_level = 'producer_name' or public_producer_name is null)
);
