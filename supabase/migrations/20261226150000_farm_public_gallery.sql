create table if not exists public.farm_gallery_posts (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  author_auth_user_id uuid not null references auth.users(id) on delete cascade,
  image_path text not null unique,
  created_at timestamptz not null default now(),
  constraint farm_gallery_posts_image_path_check check (length(image_path) between 8 and 500)
);

create index if not exists farm_gallery_posts_farm_created_idx
  on public.farm_gallery_posts(farm_id, created_at desc);

alter table public.farm_gallery_posts enable row level security;

grant select on public.farm_gallery_posts to anon, authenticated;
grant insert, delete on public.farm_gallery_posts to authenticated;

drop policy if exists farm_gallery_posts_public_read on public.farm_gallery_posts;
create policy farm_gallery_posts_public_read on public.farm_gallery_posts
  for select to anon, authenticated using (true);

drop policy if exists farm_gallery_posts_owner_insert on public.farm_gallery_posts;
create policy farm_gallery_posts_owner_insert on public.farm_gallery_posts
  for insert to authenticated
  with check (
    author_auth_user_id = (select auth.uid())
    and exists (
      select 1
      from public.farms f
      join public.users u on u.id = f.owner_user_id
      where f.id = farm_id
        and u.auth_user_id = (select auth.uid())
    )
  );

drop policy if exists farm_gallery_posts_owner_delete on public.farm_gallery_posts;
create policy farm_gallery_posts_owner_delete on public.farm_gallery_posts
  for delete to authenticated
  using (
    author_auth_user_id = (select auth.uid())
    and exists (
      select 1
      from public.farms f
      join public.users u on u.id = f.owner_user_id
      where f.id = farm_id
        and u.auth_user_id = (select auth.uid())
    )
  );

create table if not exists public.farm_gallery_likes (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.farm_gallery_posts(id) on delete cascade,
  visitor_key uuid not null,
  created_at timestamptz not null default now(),
  constraint farm_gallery_likes_post_visitor_unique unique(post_id, visitor_key)
);

create index if not exists farm_gallery_likes_post_idx
  on public.farm_gallery_likes(post_id);

alter table public.farm_gallery_likes enable row level security;
grant insert on public.farm_gallery_likes to anon, authenticated;

drop policy if exists farm_gallery_likes_visitor_insert on public.farm_gallery_likes;
create policy farm_gallery_likes_visitor_insert on public.farm_gallery_likes
  for insert to anon, authenticated
  with check (visitor_key is not null);

create or replace view public.farm_gallery_post_like_counts
with (security_invoker = false) as
select post_id, count(*)::integer as likes_count
from public.farm_gallery_likes
group by post_id;

revoke all on public.farm_gallery_post_like_counts from public;
grant select on public.farm_gallery_post_like_counts to anon, authenticated;

create or replace view public.farm_gallery_profiles_public
with (security_invoker = false) as
select
  s.id as seller_id,
  s.display_name,
  s.region,
  s.city,
  f.id as farm_id,
  f.farm_name
from public.marketplace_sellers s
join public.farms f on f.owner_user_id = s.owner_user_id
where s.seller_type = 'farmer'
  and s.verification_status = 'verified'
  and f.status = 'active';

revoke all on public.farm_gallery_profiles_public from public;
grant select on public.farm_gallery_profiles_public to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('farm-gallery-images', 'farm-gallery-images', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
set public = true, file_size_limit = 5242880, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists farm_gallery_images_owner_insert on storage.objects;
create policy farm_gallery_images_owner_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'farm-gallery-images'
    and exists (
      select 1
      from public.farms f
      join public.users u on u.id = f.owner_user_id
      where f.id::text = (storage.foldername(name))[1]
        and u.auth_user_id = (select auth.uid())
    )
  );

drop policy if exists farm_gallery_images_owner_select on storage.objects;
create policy farm_gallery_images_owner_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'farm-gallery-images'
    and exists (
      select 1
      from public.farms f
      join public.users u on u.id = f.owner_user_id
      where f.id::text = (storage.foldername(name))[1]
        and u.auth_user_id = (select auth.uid())
    )
  );

drop policy if exists farm_gallery_images_owner_delete on storage.objects;
create policy farm_gallery_images_owner_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'farm-gallery-images'
    and exists (
      select 1
      from public.farms f
      join public.users u on u.id = f.owner_user_id
      where f.id::text = (storage.foldername(name))[1]
        and u.auth_user_id = (select auth.uid())
    )
  );
