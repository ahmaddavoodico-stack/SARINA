drop policy if exists marketplace_product_gallery_images_read on public.marketplace_product_gallery_images;
drop policy if exists marketplace_product_gallery_images_public_read on public.marketplace_product_gallery_images;
drop policy if exists marketplace_product_gallery_images_authenticated_read on public.marketplace_product_gallery_images;

-- Public Mini Apps may read links only for products already published.
create policy marketplace_product_gallery_images_public_read
on public.marketplace_product_gallery_images
for select to anon
using (
  exists (
    select 1
    from public.marketplace_products p
    where p.id = product_id
      and p.status = 'published'
  )
);

-- Signed-in owners may also read links for their own draft/unpublished products.
-- This owner-only branch is kept out of the anon policy because anon has no
-- SELECT privilege on marketplace_sellers.
create policy marketplace_product_gallery_images_authenticated_read
on public.marketplace_product_gallery_images
for select to authenticated
using (
  exists (
    select 1
    from public.marketplace_products p
    where p.id = product_id
      and p.status = 'published'
  )
  or exists (
    select 1
    from public.marketplace_products p
    join public.marketplace_sellers s on s.id = p.seller_id
    join public.users u on u.id = s.owner_user_id
    where p.id = product_id
      and u.auth_user_id = (select auth.uid())
  )
);
