begin;
create table if not exists public.farm_scene_snapshots (
  farm_id uuid primary key references public.farms(id) on delete cascade,
  source_fingerprint text not null,
  engine_version text not null default 'farm-scene-v1',
  scene_document jsonb not null,
  gis_status text not null default '',
  generated_at timestamptz not null default now(),
  expires_at timestamptz not null,
  generated_by_auth_user_id uuid null references auth.users(id) on delete set null,
  constraint farm_scene_snapshots_document_object check (jsonb_typeof(scene_document) = 'object'),
  constraint farm_scene_snapshots_fingerprint_length check (length(source_fingerprint) between 8 and 180)
);
create index if not exists farm_scene_snapshots_expiry_idx on public.farm_scene_snapshots(expires_at);
alter table public.farm_scene_snapshots enable row level security;
revoke all on public.farm_scene_snapshots from anon, public;
grant select, insert, update on public.farm_scene_snapshots to authenticated;
drop policy if exists farm_scene_snapshots_authorized_read on public.farm_scene_snapshots;
create policy farm_scene_snapshots_authorized_read on public.farm_scene_snapshots
for select to authenticated using (
  exists (
    select 1 from public.farms f
    join public.users u on u.id = f.owner_user_id
    where f.id = farm_scene_snapshots.farm_id and u.auth_user_id = (select auth.uid())
  )
  or public.is_current_user_active_expert_for_farm(farm_id)
  or public.is_sarina_admin()
);
drop policy if exists farm_scene_snapshots_owner_insert on public.farm_scene_snapshots;
create policy farm_scene_snapshots_owner_insert on public.farm_scene_snapshots
for insert to authenticated with check (
  exists (
    select 1 from public.farms f
    join public.users u on u.id = f.owner_user_id
    where f.id = farm_scene_snapshots.farm_id and u.auth_user_id = (select auth.uid())
  )
);
drop policy if exists farm_scene_snapshots_owner_update on public.farm_scene_snapshots;
create policy farm_scene_snapshots_owner_update on public.farm_scene_snapshots
for update to authenticated using (
  exists (
    select 1 from public.farms f
    join public.users u on u.id = f.owner_user_id
    where f.id = farm_scene_snapshots.farm_id and u.auth_user_id = (select auth.uid())
  )
) with check (
  exists (
    select 1 from public.farms f
    join public.users u on u.id = f.owner_user_id
    where f.id = farm_scene_snapshots.farm_id and u.auth_user_id = (select auth.uid())
  )
);
comment on table public.farm_scene_snapshots is 'Private, versioned cache of generated farm scene documents. Only the farm owner may write; authorized experts/admins may read under the same farm access rules as farm_map_layouts.';
commit;
