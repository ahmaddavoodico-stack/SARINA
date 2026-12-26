drop view if exists public.farm_gallery_post_like_counts;
drop view if exists public.farm_gallery_profiles_public;
drop policy if exists farms_verified_gallery_profile_read on public.farms;
revoke select (id, owner_user_id, farm_name, status) on public.farms from anon, authenticated;
revoke select (owner_user_id) on public.marketplace_sellers from anon, authenticated;

create view public.farm_gallery_profiles_public
with (security_barrier = true) as
select s.id as seller_id, s.display_name, s.region, s.city,
       f.id as farm_id, f.farm_name
from public.marketplace_sellers s
join public.farms f on f.owner_user_id = s.owner_user_id
where s.seller_type = 'farmer'
  and s.verification_status = 'verified'
  and f.status = 'active';
revoke all on public.farm_gallery_profiles_public from public;
grant select on public.farm_gallery_profiles_public to anon, authenticated;