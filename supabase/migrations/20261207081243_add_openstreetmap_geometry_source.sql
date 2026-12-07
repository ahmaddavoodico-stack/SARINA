ALTER TABLE public.farm_map_features
  DROP CONSTRAINT farm_map_features_source_check;

ALTER TABLE public.farm_map_features
  ADD CONSTRAINT farm_map_features_source_check
  CHECK (geometry_source = ANY (ARRAY[
    'farmer_drawn'::text,
    'device_gps'::text,
    'surveyed'::text,
    'imported_verified'::text,
    'specialist_drawn'::text,
    'openstreetmap'::text
  ]));