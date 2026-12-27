-- Family products: ready stock and made-to-order supply, linked to the public farm gallery.
alter table public.marketplace_products
  add column if not exists supply_mode text not null default 'ready_stock',
  add column if not exists production_capacity_qty numeric,
  add column if not exists production_lead_time_days integer,
  add column if not exists production_minimum_qty numeric,
  add column if not exists production_notes text;

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.marketplace_products'::regclass and conname = 'marketplace_products_supply_mode_check') then
    alter table public.marketplace_products add constraint marketplace_products_supply_mode_check
      check (supply_mode = any (array['ready_stock','made_to_order','stock_and_made_to_order']));
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.marketplace_products'::regclass and conname = 'marketplace_products_production_capacity_check') then
    alter table public.marketplace_products add constraint marketplace_products_production_capacity_check
      check (production_capacity_qty is null or production_capacity_qty >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.marketplace_products'::regclass and conname = 'marketplace_products_production_lead_time_check') then
    alter table public.marketplace_products add constraint marketplace_products_production_lead_time_check
      check (production_lead_time_days is null or production_lead_time_days between 0 and 365);
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.marketplace_products'::regclass and conname = 'marketplace_products_production_minimum_check') then
    alter table public.marketplace_products add constraint marketplace_products_production_minimum_check
      check (production_minimum_qty is null or production_minimum_qty > 0);
  end if;
end $$;

alter table public.marketplace_quote_requests
  add column if not exists request_kind text not null default 'price_quote',
  add column if not exists requested_delivery_date date;

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.marketplace_quote_requests'::regclass and conname = 'marketplace_quote_requests_request_kind_check') then
    alter table public.marketplace_quote_requests add constraint marketplace_quote_requests_request_kind_check
      check (request_kind = any (array['price_quote','custom_production']));
  end if;
end $$;

alter table public.farm_gallery_posts
  add column if not exists product_id uuid references public.marketplace_products(id) on delete set null;

create index if not exists farm_gallery_posts_product_idx
  on public.farm_gallery_posts(product_id) where product_id is not null;

drop policy if exists farm_gallery_posts_product_link_guard on public.farm_gallery_posts;
create policy farm_gallery_posts_product_link_guard
  on public.farm_gallery_posts as restrictive for insert to authenticated
  with check (
    product_id is null or exists (
      select 1
      from public.marketplace_products p
      join public.marketplace_sellers s on s.id = p.seller_id
      join public.farms f on f.id = farm_gallery_posts.farm_id
      where p.id = farm_gallery_posts.product_id
        and s.owner_user_id = f.owner_user_id
        and p.status = 'published'
        and p.market_section = 'farmer_products'
    )
  );

grant select (product_id) on public.farm_gallery_posts to anon, authenticated;
grant select (supply_mode, production_capacity_qty, production_lead_time_days, production_minimum_qty, production_notes)
  on public.marketplace_products to anon, authenticated;
grant select (request_kind, requested_delivery_date)
  on public.marketplace_quote_requests to authenticated;

create table if not exists public.farm_gallery_post_events (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.farm_gallery_posts(id) on delete cascade,
  event_type text not null check (event_type = any (array['view','share'])),
  visitor_key uuid not null,
  event_day date not null default ((now() at time zone 'UTC')::date),
  created_at timestamptz not null default now(),
  constraint farm_gallery_post_events_daily_unique unique (post_id, event_type, visitor_key, event_day)
);

create index if not exists farm_gallery_post_events_post_day_idx
  on public.farm_gallery_post_events(post_id, event_day desc, event_type);

alter table public.farm_gallery_post_events enable row level security;

grant insert (post_id, event_type, visitor_key) on public.farm_gallery_post_events to anon, authenticated;
grant select (post_id, event_type, event_day) on public.farm_gallery_post_events to authenticated;

drop policy if exists farm_gallery_post_events_public_insert on public.farm_gallery_post_events;
create policy farm_gallery_post_events_public_insert on public.farm_gallery_post_events
  for insert to anon, authenticated
  with check (exists (select 1 from public.farm_gallery_posts p where p.id = post_id));

drop policy if exists farm_gallery_post_events_owner_read on public.farm_gallery_post_events;
create policy farm_gallery_post_events_owner_read on public.farm_gallery_post_events
  for select to authenticated
  using (
    exists (
      select 1
      from public.farm_gallery_posts p
      join public.farms f on f.id = p.farm_id
      join public.users u on u.id = f.owner_user_id
      where p.id = post_id and u.auth_user_id = (select auth.uid())
    )
  );
