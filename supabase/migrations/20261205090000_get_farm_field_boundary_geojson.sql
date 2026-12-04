-- Return farm field geometry as GeoJSON for authenticated spatial analysis.
-- SECURITY INVOKER preserves the caller's farm_fields RLS visibility.

create or replace function public.get_farm_field_boundary_geojson(p_farm_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'id', ff.id,
    'boundary', public.st_asgeojson(ff.boundary)::jsonb,
    'area', ff.area,
    'area_unit', ff.area_unit,
    'boundary_capture_method', ff.boundary_capture_method,
    'boundary_confirmed_at', ff.boundary_confirmed_at
  )
  from public.farm_fields ff
  where ff.farm_id = p_farm_id
    and ff.boundary is not null
    and (select auth.uid()) is not null
  order by ff.created_at asc
  limit 1;
$$;

revoke all on function public.get_farm_field_boundary_geojson(uuid) from public, anon;
grant execute on function public.get_farm_field_boundary_geojson(uuid) to authenticated;

comment on function public.get_farm_field_boundary_geojson(uuid) is
  'Returns the first farm field boundary as GeoJSON under caller RLS; used by satellite and spatial evidence adapters.';
