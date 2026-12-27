grant select (post_id) on public.farm_gallery_views to anon, authenticated;
drop policy if exists farm_gallery_views_public_count_read on public.farm_gallery_views;
create policy farm_gallery_views_public_count_read on public.farm_gallery_views
  for select to anon, authenticated
  using (true);

create or replace view public.farm_gallery_post_view_counts
with (security_invoker = true) as
select post_id, count(*)::integer as views_count
from public.farm_gallery_views
group by post_id;

revoke all on public.farm_gallery_post_view_counts from public;
grant select on public.farm_gallery_post_view_counts to anon, authenticated;
