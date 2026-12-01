-- Allow approved specialist sellers to appear in the shared agricultural supplies catalog.
-- Existing seller verification and product publication checks remain mandatory.
begin;

drop policy if exists marketplace_products_read on public.marketplace_products;

create policy marketplace_products_read
on public.marketplace_products
for select to anon, authenticated
using (
  (
    status = 'published'
    and private.marketplace_seller_is_verified(seller_id)
    and (
      market_section <> 'company_supplies'
      or exists (
        select 1
        from public.marketplace_sellers s
        where s.id = marketplace_products.seller_id
          and s.seller_type in ('company', 'specialist')
      )
    )
  )
  or (
    (select auth.uid()) is not null
    and private.marketplace_seller_is_owner(seller_id)
  )
);

commit;
