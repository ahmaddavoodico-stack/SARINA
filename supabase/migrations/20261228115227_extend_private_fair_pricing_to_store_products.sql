alter table public.marketplace_offer_pricing_profiles
  alter column offer_id drop not null,
  add column if not exists product_id uuid references public.marketplace_products(id) on delete cascade;
alter table public.marketplace_offer_pricing_profiles
  add constraint marketplace_offer_pricing_product_id_key unique (product_id);
alter table public.marketplace_offer_pricing_profiles
  add constraint marketplace_offer_pricing_exactly_one_target
  check ((offer_id is not null) <> (product_id is not null));
drop policy if exists marketplace_offer_pricing_owner_insert on public.marketplace_offer_pricing_profiles;
drop policy if exists marketplace_offer_pricing_owner_update on public.marketplace_offer_pricing_profiles;
create policy marketplace_offer_pricing_owner_insert on public.marketplace_offer_pricing_profiles
for insert to authenticated with check (
  private.marketplace_seller_is_owner(seller_id)
  and (
    (offer_id is not null and exists (select 1 from public.marketplace_produce_offers o where o.id=offer_id and o.seller_id=seller_id))
    or
    (product_id is not null and exists (select 1 from public.marketplace_products p where p.id=product_id and p.seller_id=seller_id))
  )
);
create policy marketplace_offer_pricing_owner_update on public.marketplace_offer_pricing_profiles
for update to authenticated using (private.marketplace_seller_is_owner(seller_id))
with check (
  private.marketplace_seller_is_owner(seller_id)
  and (
    (offer_id is not null and exists (select 1 from public.marketplace_produce_offers o where o.id=offer_id and o.seller_id=seller_id))
    or
    (product_id is not null and exists (select 1 from public.marketplace_products p where p.id=product_id and p.seller_id=seller_id))
  )
);
comment on column public.marketplace_offer_pricing_profiles.product_id is
  'Optional target for farmer store products; exactly one of product_id or offer_id must be set.';
