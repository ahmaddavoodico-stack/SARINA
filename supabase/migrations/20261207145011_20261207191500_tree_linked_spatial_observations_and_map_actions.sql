-- Link field observations to an individual tree while preserving farm-level ownership.
ALTER TABLE public.farm_observations
  ADD COLUMN IF NOT EXISTS tree_id uuid,
  ADD COLUMN IF NOT EXISTS location geometry(Point, 4326);

CREATE UNIQUE INDEX IF NOT EXISTS farm_observations_id_farm_id_key
  ON public.farm_observations (id, farm_id);

ALTER TABLE public.farm_observations
  ADD CONSTRAINT farm_observations_tree_farm_fkey
  FOREIGN KEY (tree_id, farm_id)
  REFERENCES public.farm_trees (id, farm_id)
  ON DELETE RESTRICT;

ALTER TABLE public.farm_observations
  ADD CONSTRAINT farm_observations_location_geometry_check
  CHECK (
    location IS NULL OR (
      ST_SRID(location) = 4326
      AND GeometryType(location) = 'POINT'
      AND NOT ST_IsEmpty(location)
      AND ST_X(location) BETWEEN -180 AND 180
      AND ST_Y(location) BETWEEN -90 AND 90
    )
  );

CREATE INDEX IF NOT EXISTS farm_observations_tree_farm_idx
  ON public.farm_observations (farm_id, tree_id)
  WHERE tree_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS farm_observations_location_gix
  ON public.farm_observations USING gist (location)
  WHERE location IS NOT NULL;

-- Map actions can explicitly target the tree and observation that motivated them.
ALTER TABLE public.farm_map_features
  ADD COLUMN IF NOT EXISTS related_tree_id uuid,
  ADD COLUMN IF NOT EXISTS related_observation_id uuid,
  ADD COLUMN IF NOT EXISTS action_status text;

ALTER TABLE public.farm_map_features
  ADD CONSTRAINT farm_map_features_related_tree_farm_fkey
  FOREIGN KEY (related_tree_id, farm_id)
  REFERENCES public.farm_trees (id, farm_id)
  ON DELETE RESTRICT;

ALTER TABLE public.farm_map_features
  ADD CONSTRAINT farm_map_features_related_observation_farm_fkey
  FOREIGN KEY (related_observation_id, farm_id)
  REFERENCES public.farm_observations (id, farm_id)
  ON DELETE RESTRICT;

ALTER TABLE public.farm_map_features
  ADD CONSTRAINT farm_map_features_action_status_check
  CHECK (
    action_status IS NULL OR
    action_status IN ('proposed', 'awaiting_approval', 'approved', 'in_progress', 'completed', 'rejected', 'cancelled')
  );

CREATE INDEX IF NOT EXISTS farm_map_features_related_tree_idx
  ON public.farm_map_features (farm_id, related_tree_id)
  WHERE related_tree_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS farm_map_features_related_observation_idx
  ON public.farm_map_features (farm_id, related_observation_id)
  WHERE related_observation_id IS NOT NULL;

COMMENT ON COLUMN public.farm_observations.tree_id IS
  'Optional individual tree dossier link; must belong to the same farm.';
COMMENT ON COLUMN public.farm_observations.location IS
  'Exact WGS84 point for a field observation; independent of 3D presentation coordinates.';
COMMENT ON COLUMN public.farm_map_features.related_tree_id IS
  'Optional tree dossier targeted by a specialist map action.';
COMMENT ON COLUMN public.farm_map_features.related_observation_id IS
  'Optional observation that motivated this mapped action.';
COMMENT ON COLUMN public.farm_map_features.action_status IS
  'Lifecycle of a mapped specialist action; null for ordinary map features.';