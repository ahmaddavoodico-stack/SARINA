revoke select on public.farm_gallery_likes from anon, authenticated;
grant select (post_id) on public.farm_gallery_likes to anon, authenticated;
grant select (owner_user_id) on public.marketplace_sellers to anon, authenticated;