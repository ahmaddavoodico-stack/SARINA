-- Restrict gallery post creation to authenticated farm owners.
revoke insert on public.farm_gallery_posts from anon, public;
revoke insert (farm_id, image_path, product_id) on public.farm_gallery_posts from anon, public;
grant insert (farm_id, image_path, product_id) on public.farm_gallery_posts to authenticated;
