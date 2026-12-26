drop view if exists public.farm_gallery_post_like_counts;
create view public.farm_gallery_post_like_counts
with (security_invoker = true) as
select post_id, count(*)::integer as likes_count
from public.farm_gallery_likes
group by post_id;
revoke all on public.farm_gallery_post_like_counts from public;
grant select on public.farm_gallery_post_like_counts to anon, authenticated;

drop policy if exists farm_gallery_likes_public_count_read on public.farm_gallery_likes;
create policy farm_gallery_likes_public_count_read on public.farm_gallery_likes
  for select to anon, authenticated using (true);
grant select (post_id) on public.farm_gallery_likes to anon, authenticated;

drop view if exists public.farm_gallery_profiles_public;
create policy farms_verified_gallery_profile_read on public.farms
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.marketplace_sellers s
      where s.owner_user_id = farms.owner_user_id
        and s.seller_type = 'farmer'
        and s.verification_status = 'verified'
    )
  );
grant select (id, owner_user_id, farm_name, status) on public.farms to anon, authenticated;

create view public.farm_gallery_profiles_public
with (security_invoker = true) as
select s.id as seller_id, s.display_name, s.region, s.city,
       f.id as farm_id, f.farm_name
from public.marketplace_sellers s
join public.farms f on f.owner_user_id = s.owner_user_id
where s.seller_type = 'farmer'
  and s.verification_status = 'verified'
  and f.status = 'active';
revoke all on public.farm_gallery_profiles_public from public;
grant select on public.farm_gallery_profiles_public to anon, authenticated;
