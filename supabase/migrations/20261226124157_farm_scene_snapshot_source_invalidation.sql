begin;
create schema if not exists private;

create or replace function private.invalidate_farm_scene_snapshot()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if tg_table_name = 'farms' then
    if tg_op <> 'INSERT' then
      update public.farm_scene_snapshots set expires_at = now() where farm_id = old.id;
    end if;
    if tg_op <> 'DELETE' then
      update public.farm_scene_snapshots set expires_at = now() where farm_id = new.id;
    end if;
  else
    if tg_op <> 'INSERT' then
      update public.farm_scene_snapshots set expires_at = now() where farm_id = old.farm_id;
    end if;
    if tg_op <> 'DELETE' then
      update public.farm_scene_snapshots set expires_at = now() where farm_id = new.farm_id;
    end if;
  end if;
  return null;
end;
$$;

revoke all on function private.invalidate_farm_scene_snapshot() from public, anon, authenticated;

drop trigger if exists farm_scene_snapshot_invalidate_farm on public.farms;
create trigger farm_scene_snapshot_invalidate_farm
after update of farm_name, total_area, area_unit, registration_profile
on public.farms
for each row execute function private.invalidate_farm_scene_snapshot();

drop trigger if exists farm_scene_snapshot_invalidate_fields on public.farm_fields;
create trigger farm_scene_snapshot_invalidate_fields
after insert or update or delete on public.farm_fields
for each row execute function private.invalidate_farm_scene_snapshot();

drop trigger if exists farm_scene_snapshot_invalidate_crops on public.crop_cycles;
create trigger farm_scene_snapshot_invalidate_crops
after insert or update or delete on public.crop_cycles
for each row execute function private.invalidate_farm_scene_snapshot();

drop trigger if exists farm_scene_snapshot_invalidate_trees on public.farm_trees;
create trigger farm_scene_snapshot_invalidate_trees
after insert or update or delete on public.farm_trees
for each row execute function private.invalidate_farm_scene_snapshot();

drop trigger if exists farm_scene_snapshot_invalidate_assets on public.farm_assets;
create trigger farm_scene_snapshot_invalidate_assets
after insert or update or delete on public.farm_assets
for each row execute function private.invalidate_farm_scene_snapshot();

drop trigger if exists farm_scene_snapshot_invalidate_features on public.farm_map_features;
create trigger farm_scene_snapshot_invalidate_features
after insert or update or delete on public.farm_map_features
for each row execute function private.invalidate_farm_scene_snapshot();

drop trigger if exists farm_scene_snapshot_invalidate_registration on public.sarina_farm_registration_drafts;
create trigger farm_scene_snapshot_invalidate_registration
after insert or update or delete on public.sarina_farm_registration_drafts
for each row execute function private.invalidate_farm_scene_snapshot();

comment on function private.invalidate_farm_scene_snapshot() is
  'Internal trigger-only invalidation for private farm scene snapshots whenever source farm records change.';
commit;
