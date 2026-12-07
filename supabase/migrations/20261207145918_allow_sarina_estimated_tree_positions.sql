ALTER TABLE public.farm_trees
  DROP CONSTRAINT farm_trees_location_source_check;

ALTER TABLE public.farm_trees
  ADD CONSTRAINT farm_trees_location_source_check
  CHECK (
    (location IS NULL AND location_source IS NULL)
    OR (
      location IS NOT NULL
      AND location_source IN (
        'farmer_pin',
        'device_gps',
        'surveyed',
        'imported_verified',
        'sarina_estimated'
      )
    )
  );

COMMENT ON COLUMN public.farm_trees.location_source IS
  'Provenance of the WGS84 point. sarina_estimated marks a questionnaire-derived proposed position that has not been farmer-confirmed.';