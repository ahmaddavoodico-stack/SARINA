drop policy if exists marketplace_product_gallery_images_owner_insert on public.marketplace_product_gallery_images;

create policy marketplace_product_gallery_images_owner_insert
on public.marketplace_product_gallery_images
for insert to authenticated
with check (
  exists (
    select 1
    from public.marketplace_products p
    join public.marketplace_sellers s on s.id = p.seller_id
    join public.users u on u.id = s.owner_user_id
    join public.farm_gallery_posts g
      on g.id = marketplace_product_gallery_images.gallery_post_id
    join public.farms f on f.id = g.farm_id
    where p.id = marketplace_product_gallery_images.product_id
      and u.auth_user_id = (select auth.uid())
      and f.owner_user_id = s.owner_user_id
      and p.market_section = 'farmer_products'
  )
);
