drop policy if exists farm_gallery_posts_owner_insert on public.farm_gallery_posts;
drop policy if exists farm_gallery_posts_owner_delete on public.farm_gallery_posts;
alter table public.farm_gallery_posts drop column if exists author_auth_user_id;
revoke select on public.farm_gallery_posts from anon, authenticated;
grant select (id, farm_id, image_path, created_at) on public.farm_gallery_posts to anon, authenticated;
grant insert, delete on public.farm_gallery_posts to authenticated;
create policy farm_gallery_posts_owner_insert on public.farm_gallery_posts
for insert to authenticated with check (
  exists (
    select 1 from public.farms f
    join public.users u on u.id = f.owner_user_id
    where f.id = farm_id and u.auth_user_id = (select auth.uid())
  )
);
create policy farm_gallery_posts_owner_delete on public.farm_gallery_posts
for delete to authenticated using (
  exists (
    select 1 from public.farms f
    join public.users u on u.id = f.owner_user_id
    where f.id = farm_id and u.auth_user_id = (select auth.uid())
  )
);