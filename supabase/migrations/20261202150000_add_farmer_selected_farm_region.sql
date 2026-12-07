-- Store the farmer-confirmed administrative location of each farm.
-- These descriptive fields are intentionally separate from admin_region_id,
-- which remains reserved for centrally assigned administrative scope.
ALTER TABLE public.farms
  ADD COLUMN IF NOT EXISTS farm_province text,
  ADD COLUMN IF NOT EXISTS farm_district text;

COMMENT ON COLUMN public.farms.farm_province IS
  'Province/state name entered or confirmed by the farm owner; not an administrative assignment.';
COMMENT ON COLUMN public.farms.farm_district IS
  'District/county name entered or confirmed by the farm owner; not an administrative assignment.';
