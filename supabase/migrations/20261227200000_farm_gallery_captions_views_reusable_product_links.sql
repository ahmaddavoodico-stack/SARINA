alter table public.farm_gallery_posts
  add column if not exists caption text,
  add column if not exists category_code text not null default 'farm_life';

alter table public.farm_gallery_posts
  drop constraint if exists farm_gallery_posts_category_code_check;
alter table public.farm_gallery_posts
  add constraint farm_gallery_posts_category_code_check
  check (category_code in ('product','harvest','cultivation','farm_life','livestock','family_activity','other'));

grant update on public.farm_gallery_posts to authenticated;
drop policy if exists farm_gallery_posts_owner_update on public.farm_gallery_posts;
create policy farm_gallery_posts_owner_update on public.farm_gallery_posts
  for update to authenticated
  using (
    exists (
      select 1 from public.farms f
      join public.users u on u.id = f.owner_user_id
      where f.id = farm_id and u.auth_user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.farms f
      join public.users u on u.id = f.owner_user_id
      where f.id = farm_id and u.auth_user_id = (select auth.uid())
    )
  );

create table if not exists public.farm_gallery_views (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.farm_gallery_posts(id) on delete cascade,
  visitor_key uuid not null,
  created_at timestamptz not null default now(),
  constraint farm_gallery_views_post_visitor_unique unique(post_id, visitor_key)
);
create index if not exists farm_gallery_views_post_idx on public.farm_gallery_views(post_id);
alter table public.farm_gallery_views enable row level security;
grant insert on public.farm_gallery_views to anon, authenticated;
drop policy if exists farm_gallery_views_visitor_insert on public.farm_gallery_views;
create policy farm_gallery_views_visitor_insert on public.farm_gallery_views
  for insert to anon, authenticated
  with check (visitor_key is not null);

create or replace view public.farm_gallery_post_view_counts
with (security_invoker = false) as
select post_id, count(*)::integer as views_count
from public.farm_gallery_views
group by post_id;
revoke all on public.farm_gallery_post_view_counts from public;
grant select on public.farm_gallery_post_view_counts to anon, authenticated;

create table if not exists public.marketplace_product_gallery_images (
  product_id uuid not null references public.marketplace_products(id) on delete cascade,
  gallery_post_id uuid not null references public.farm_gallery_posts(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (product_id, gallery_post_id)
);
create index if not exists marketplace_product_gallery_images_post_idx
  on public.marketplace_product_gallery_images(gallery_post_id);
alter table public.marketplace_product_gallery_images enable row level security;
grant select on public.marketplace_product_gallery_images to anon, authenticated;
grant insert, delete on public.marketplace_product_gallery_images to authenticated;

drop policy if exists marketplace_product_gallery_images_read on public.marketplace_product_gallery_images;
create policy marketplace_product_gallery_images_read on public.marketplace_product_gallery_images
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.marketplace_products p
      where p.id = product_id and p.status = 'published'
    )
    or exists (
      select 1
      from public.marketplace_products p
      join public.marketplace_sellers s on s.id = p.seller_id
      join public.users u on u.id = s.owner_user_id
      where p.id = product_id and u.auth_user_id = (select auth.uid())
    )
  );

drop policy if exists marketplace_product_gallery_images_owner_insert on public.marketplace_product_gallery_images;
create policy marketplace_product_gallery_images_owner_insert on public.marketplace_product_gallery_images
  for insert to authenticated
  with check (
    exists (
      select 1
      from public.marketplace_products p
      join public.marketplace_sellers s on s.id = p.seller_id
      join public.users u on u.id = s.owner_user_id
      join public.farm_gallery_posts g on g.id = gallery_post_id
      join public.farms f on f.id = g.farm_id
      where p.id = product_id
        and u.auth_user_id = (select auth.uid())
        and f.owner_user_id = s.owner_user_id
        and p.market_section = 'farmer_products'
    )
  );

drop policy if exists marketplace_product_gallery_images_owner_delete on public.marketplace_product_gallery_images;
create policy marketplace_product_gallery_images_owner_delete on public.marketplace_product_gallery_images
  for delete to authenticated
  using (
    exists (
      select 1
      from public.marketplace_products p
      join public.marketplace_sellers s on s.id = p.seller_id
      join public.users u on u.id = s.owner_user_id
      where p.id = product_id and u.auth_user_id = (select auth.uid())
    )
  );
