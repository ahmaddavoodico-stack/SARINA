-- Persistent, farmer-owned visual layout for the isometric farm builder.
-- Stores schematic display coordinates only; it does not replace surveyed GIS geometry.
begin;
create table if not exists public.farm_map_layouts (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null unique references public.farms(id) on delete cascade,
  layout jsonb not null default '{"version":1,"items":[]}'::jsonb,
  updated_by_auth_user_id uuid null references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint farm_map_layouts_layout_object check (jsonb_typeof(layout) = 'object'),
  constraint farm_map_layouts_items_array check (
    jsonb_typeof(layout->'items') = 'array'
    and jsonb_array_length(layout->'items') <= 500
  )
);
create index if not exists farm_map_layouts_updated_at_idx on public.farm_map_layouts(updated_at desc);
alter table public.farm_map_layouts enable row level security;
revoke all on public.farm_map_layouts from anon, public;
grant select, insert, update on public.farm_map_layouts to authenticated;
drop policy if exists farm_map_layouts_owner_read on public.farm_map_layouts;
create policy farm_map_layouts_owner_read on public.farm_map_layouts
for select to authenticated using (
  exists (
    select 1 from public.farms f
    join public.users u on u.id = f.owner_user_id
    where f.id = farm_map_layouts.farm_id and u.auth_user_id = (select auth.uid())
  )
  or public.is_current_user_active_expert_for_farm(farm_id)
  or public.is_sarina_admin()
);
drop policy if exists farm_map_layouts_owner_insert on public.farm_map_layouts;
create policy farm_map_layouts_owner_insert on public.farm_map_layouts
for insert to authenticated with check (
  exists (
    select 1 from public.farms f
    join public.users u on u.id = f.owner_user_id
    where f.id = farm_map_layouts.farm_id and u.auth_user_id = (select auth.uid())
  )
);
drop policy if exists farm_map_layouts_owner_update on public.farm_map_layouts;
create policy farm_map_layouts_owner_update on public.farm_map_layouts
for update to authenticated using (
  exists (
    select 1 from public.farms f
    join public.users u on u.id = f.owner_user_id
    where f.id = farm_map_layouts.farm_id and u.auth_user_id = (select auth.uid())
  )
) with check (
  exists (
    select 1 from public.farms f
    join public.users u on u.id = f.owner_user_id
    where f.id = farm_map_layouts.farm_id and u.auth_user_id = (select auth.uid())
  )
);
commit;
