revoke insert on public.farm_gallery_posts from authenticated;
grant insert (farm_id, image_path) on public.farm_gallery_posts to authenticated;
revoke insert on public.farm_gallery_likes from anon, authenticated;
grant insert (post_id, visitor_key) on public.farm_gallery_likes to anon, authenticated;